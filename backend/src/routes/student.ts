import { Router } from 'express';
import { z } from 'zod';
import { pool, writeAuditLog } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const studentRouter = Router();

studentRouter.use(requireAuth, requireRole('student'));

studentRouter.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const studentId = req.user!.id;
    const academicYear = typeof req.query.academicYear === 'string' ? req.query.academicYear.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const profileRes = await pool.query(
      `SELECT u.id, u.mobile, u.student_code, u.email, u.preferred_lang, u.must_change_password, u.last_login_at,
              sp.full_name_mr, sp.full_name_en, sp.category, sp.dob, sp.gender, sp.alt_phone,
              sp.address_mr, sp.address_en, sp.college_name_mr, sp.college_name_en,
              sp.course_name, sp.current_academic_year, sp.application_status,
              sp.docs_status_json, sp.bank_name, sp.ifsc_code, sp.account_masked, sp.updated_at
       FROM users u
       JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id = $1`,
      [studentId]
    );

    const profile = profileRes.rows[0];
    if (!profile) {
      res.status(404).json({ error: 'Student profile not found' });
      return;
    }

    const conditions = ['student_id = $1'];
    const params: unknown[] = [studentId];

    if (academicYear && academicYear !== 'all') {
      params.push(academicYear);
      conditions.push(`academic_year = $${params.length}`);
    }
    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }

    const whereClause = conditions.join(' AND ');

    const [txnsRes, summaryRes, yearsRes] = await Promise.all([
      pool.query(
        `SELECT id, academic_year, installment_label_mr, installment_label_en, txn_type,
                sanctioned_paise, disbursed_paise, txn_date, utr_no, bank_name, account_masked,
                status, remarks_mr, remarks_en
         FROM bank_transactions
         WHERE ${whereClause}
         ORDER BY txn_date DESC, id DESC`,
        params
      ),
      pool.query(
        `SELECT academic_year,
                COUNT(*)::int AS txn_count,
                COALESCE(SUM(sanctioned_paise), 0)::bigint AS total_sanctioned_paise,
                COALESCE(SUM(CASE WHEN status = 'credited' THEN disbursed_paise ELSE 0 END), 0)::bigint AS total_disbursed_paise
         FROM bank_transactions
         WHERE student_id = $1
         GROUP BY academic_year
         ORDER BY academic_year DESC`,
        [studentId]
      ),
      pool.query<{ academic_year: string }>(
        `SELECT DISTINCT academic_year FROM bank_transactions WHERE student_id = $1 ORDER BY academic_year DESC`,
        [studentId]
      ),
    ]);

    res.json({
      profile,
      transactions: txnsRes.rows,
      yearSummary: summaryRes.rows,
      availableYears: yearsRes.rows.map((r) => r.academic_year),
    });
  })
);

const updateProfileSchema = z.object({
  email: z.string().trim().email().max(160).optional().or(z.literal('')),
  altPhone: z.string().trim().max(15).optional(),
  addressMr: z.string().trim().max(500).optional(),
  addressEn: z.string().trim().max(500).optional(),
});

studentRouter.patch(
  '/profile',
  asyncHandler(async (req, res) => {
    const data = updateProfileSchema.parse(req.body);
    const studentId = req.user!.id;

    if (data.email !== undefined) {
      await pool.query('UPDATE users SET email = $1, updated_at = NOW() WHERE id = $2', [
        data.email || null,
        studentId,
      ]);
    }

    await pool.query(
      `UPDATE student_profiles
       SET alt_phone = COALESCE($1, alt_phone),
           address_mr = COALESCE($2, address_mr),
           address_en = COALESCE($3, address_en),
           updated_at = NOW()
       WHERE user_id = $4`,
      [data.altPhone ?? null, data.addressMr ?? null, data.addressEn ?? null, studentId]
    );

    await writeAuditLog(studentId, 'STUDENT_UPDATE_PROFILE', 'student_profiles', studentId);

    res.json({ ok: true });
  })
);

studentRouter.get(
  '/transactions/export.csv',
  asyncHandler(async (req, res) => {
    const studentId = req.user!.id;
    const academicYear = typeof req.query.academicYear === 'string' ? req.query.academicYear.trim() : '';

    const params: unknown[] = [studentId];
    let yearSql = '';
    if (academicYear && academicYear !== 'all') {
      params.push(academicYear);
      yearSql = `AND academic_year = $2`;
    }

    const { rows } = await pool.query(
      `SELECT academic_year, txn_date, installment_label_en, installment_label_mr,
              txn_type, sanctioned_paise, disbursed_paise, utr_no, bank_name, account_masked, status
       FROM bank_transactions
       WHERE student_id = $1 ${yearSql}
       ORDER BY txn_date DESC, id DESC`,
      params
    );

    const escapeCsv = (val: unknown): string => {
      const s = String(val ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };

    const header = [
      'Academic Year',
      'Date',
      'Installment (EN)',
      'Installment (MR)',
      'Type',
      'Sanctioned (INR)',
      'Disbursed (INR)',
      'UTR / Reference No',
      'Bank',
      'Account',
      'Status',
    ].join(',');

    const lines = rows.map((r) =>
      [
        escapeCsv(r.academic_year),
        escapeCsv(String(r.txn_date).slice(0, 10)),
        escapeCsv(r.installment_label_en),
        escapeCsv(r.installment_label_mr),
        escapeCsv(r.txn_type),
        (Number(r.sanctioned_paise) / 100).toFixed(2),
        (Number(r.disbursed_paise) / 100).toFixed(2),
        escapeCsv(r.utr_no),
        escapeCsv(r.bank_name),
        escapeCsv(r.account_masked),
        escapeCsv(r.status),
      ].join(',')
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="swadhar-transactions.csv"');
    res.send(`\uFEFF${[header, ...lines].join('\n')}`);
  })
);
