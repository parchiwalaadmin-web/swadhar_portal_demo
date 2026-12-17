import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { config } from '../config.js';
import { pool, withTransaction, writeAuditLog } from '../db.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  buildStudentsTemplateBuffer,
  buildTransactionsTemplateBuffer,
  importStudentsFromSpreadsheet,
  importTransactionsFromSpreadsheet,
} from '../services/excelImport.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('admin'));

const spreadsheetUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const pdfUpload = multer({
  storage: multer.diskStorage({
    destination: async (_req, _file, cb) => {
      const grDir = path.join(config.uploadDir, 'gr');
      await fs.mkdir(grDir, { recursive: true });
      cb(null, grDir);
    },
    filename: (_req, file, cb) => {
      const safeName = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.pdf`;
      cb(null, safeName);
    },
  }),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === 'application/pdf' || file.originalname.toLowerCase().endsWith('.pdf')) {
      cb(null, true);
    } else {
      cb(new Error('Only PDF files are allowed'));
    }
  },
});

adminRouter.get(
  '/stats',
  asyncHandler(async (_req, res) => {
    const [studentsRes, txnsRes, yearBreakdownRes] = await Promise.all([
      pool.query(
        `SELECT
           COUNT(*)::int AS total_students,
           COUNT(*) FILTER (WHERE u.is_active)::int AS active_students,
           COUNT(*) FILTER (WHERE sp.application_status = 'approved')::int AS approved_students,
           COUNT(*) FILTER (WHERE sp.application_status = 'pending')::int AS pending_students
         FROM users u
         JOIN student_profiles sp ON sp.user_id = u.id
         WHERE u.role = 'student'`
      ),
      pool.query(
        `SELECT
           COUNT(*)::int AS total_transactions,
           COALESCE(SUM(CASE WHEN status = 'credited' THEN disbursed_paise ELSE 0 END), 0)::bigint AS total_disbursed_paise
         FROM bank_transactions`
      ),
      pool.query(
        `SELECT academic_year,
                COUNT(*)::int AS txn_count,
                COALESCE(SUM(CASE WHEN status = 'credited' THEN disbursed_paise ELSE 0 END), 0)::bigint AS disbursed_paise
         FROM bank_transactions
         GROUP BY academic_year
         ORDER BY academic_year DESC`
      ),
    ]);

    res.json({
      students: studentsRes.rows[0],
      transactions: txnsRes.rows[0],
      yearBreakdown: yearBreakdownRes.rows,
    });
  })
);

adminRouter.get(
  '/students',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 20)));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const conditions = [`u.role = 'student'`];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(u.mobile ILIKE ${p} OR u.student_code ILIKE ${p} OR sp.full_name_en ILIKE ${p} OR sp.full_name_mr ILIKE ${p})`
      );
    }
    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`sp.application_status = $${params.length}`);
    }

    const where = conditions.join(' AND ');
    const offset = (page - 1) * pageSize;

    const [countRes, rowsRes] = await Promise.all([
      pool.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM users u
         JOIN student_profiles sp ON sp.user_id = u.id
         WHERE ${where}`,
        params
      ),
      pool.query(
        `SELECT u.id, u.mobile, u.student_code, u.email, u.is_active, u.last_login_at, u.created_at,
                sp.full_name_mr, sp.full_name_en, sp.category, sp.college_name_mr, sp.college_name_en,
                sp.course_name, sp.current_academic_year, sp.application_status, sp.docs_status_json,
                sp.bank_name, sp.ifsc_code, sp.account_masked
         FROM users u
         JOIN student_profiles sp ON sp.user_id = u.id
         WHERE ${where}
         ORDER BY u.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, offset]
      ),
    ]);

    res.json({
      items: rowsRes.rows,
      total: countRes.rows[0]?.total ?? 0,
      page,
      pageSize,
    });
  })
);

const createStudentSchema = z.object({
  mobile: z.string().trim().regex(/^\d{10}$/, 'Must be 10 digits'),
  studentCode: z.string().trim().min(2).max(40),
  password: z.string().min(6).max(128).default('Swadhar@123'),
  fullNameMr: z.string().trim().min(1).max(200),
  fullNameEn: z.string().trim().min(1).max(200),
  category: z.string().trim().max(24).default('SC'),
  collegeNameMr: z.string().trim().max(240).default(''),
  collegeNameEn: z.string().trim().max(240).default(''),
  courseName: z.string().trim().max(160).default(''),
  currentAcademicYear: z.string().trim().max(16).default('2025-26'),
  applicationStatus: z.enum(['pending', 'under_review', 'approved', 'rejected', 'hold']).default('pending'),
  bankName: z.string().trim().max(120).default(''),
  ifscCode: z.string().trim().max(16).default(''),
  accountMasked: z.string().trim().max(32).default(''),
});

adminRouter.post(
  '/students',
  asyncHandler(async (req, res) => {
    const data = createStudentSchema.parse(req.body);
    const hash = await bcrypt.hash(data.password, 10);

    const createdId = await withTransaction(async (client) => {
      const uRes = await client.query<{ id: number }>(
        `INSERT INTO users (mobile, student_code, password_hash, role, preferred_lang, must_change_password)
         VALUES ($1, $2, $3, 'student', 'mr', TRUE)
         RETURNING id`,
        [data.mobile, data.studentCode, hash]
      );
      const userId = uRes.rows[0].id;

      await client.query(
        `INSERT INTO student_profiles (
           user_id, full_name_mr, full_name_en, category, college_name_mr, college_name_en,
           course_name, current_academic_year, application_status, bank_name, ifsc_code, account_masked
         )
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
        [
          userId,
          data.fullNameMr,
          data.fullNameEn,
          data.category,
          data.collegeNameMr,
          data.collegeNameEn,
          data.courseName,
          data.currentAcademicYear,
          data.applicationStatus,
          data.bankName,
          data.ifscCode,
          data.accountMasked,
        ]
      );

      await writeAuditLog(req.user!.id, 'CREATE_STUDENT', 'users', userId, { studentCode: data.studentCode }, client);
      return userId;
    });

    res.status(201).json({ id: createdId });
  })
);

const updateStudentSchema = z.object({
  fullNameMr: z.string().trim().min(1).max(200).optional(),
  fullNameEn: z.string().trim().min(1).max(200).optional(),
  category: z.string().trim().max(24).optional(),
  collegeNameMr: z.string().trim().max(240).optional(),
  collegeNameEn: z.string().trim().max(240).optional(),
  courseName: z.string().trim().max(160).optional(),
  currentAcademicYear: z.string().trim().max(16).optional(),
  applicationStatus: z.enum(['pending', 'under_review', 'approved', 'rejected', 'hold']).optional(),
  docsStatusJson: z.record(z.enum(['verified', 'pending', 'rejected'])).optional(),
  bankName: z.string().trim().max(120).optional(),
  ifscCode: z.string().trim().max(16).optional(),
  accountMasked: z.string().trim().max(32).optional(),
  isActive: z.boolean().optional(),
});

adminRouter.patch(
  '/students/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const data = updateStudentSchema.parse(req.body);

    await withTransaction(async (client) => {
      if (data.isActive !== undefined) {
        await client.query('UPDATE users SET is_active = $1, updated_at = NOW() WHERE id = $2 AND role = $3', [
          data.isActive,
          id,
          'student',
        ]);
      }

      await client.query(
        `UPDATE student_profiles
         SET full_name_mr = COALESCE($1, full_name_mr),
             full_name_en = COALESCE($2, full_name_en),
             category = COALESCE($3, category),
             college_name_mr = COALESCE($4, college_name_mr),
             college_name_en = COALESCE($5, college_name_en),
             course_name = COALESCE($6, course_name),
             current_academic_year = COALESCE($7, current_academic_year),
             application_status = COALESCE($8, application_status),
             docs_status_json = COALESCE($9::jsonb, docs_status_json),
             bank_name = COALESCE($10, bank_name),
             ifsc_code = COALESCE($11, ifsc_code),
             account_masked = COALESCE($12, account_masked),
             updated_at = NOW()
         WHERE user_id = $13`,
        [
          data.fullNameMr ?? null,
          data.fullNameEn ?? null,
          data.category ?? null,
          data.collegeNameMr ?? null,
          data.collegeNameEn ?? null,
          data.courseName ?? null,
          data.currentAcademicYear ?? null,
          data.applicationStatus ?? null,
          data.docsStatusJson ? JSON.stringify(data.docsStatusJson) : null,
          data.bankName ?? null,
          data.ifscCode ?? null,
          data.accountMasked ?? null,
          id,
        ]
      );

      await writeAuditLog(req.user!.id, 'UPDATE_STUDENT', 'student_profiles', id, data, client);
    });

    res.json({ ok: true });
  })
);

adminRouter.post(
  '/students/:id/reset-password',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const { newPassword } = z.object({ newPassword: z.string().min(6).max(128) }).parse(req.body);
    const hash = await bcrypt.hash(newPassword, 10);

    await pool.query(
      `UPDATE users SET password_hash = $1, must_change_password = TRUE, updated_at = NOW()
       WHERE id = $2 AND role = 'student'`,
      [hash, id]
    );
    await writeAuditLog(req.user!.id, 'RESET_STUDENT_PASSWORD', 'users', id);
    res.json({ ok: true });
  })
);

adminRouter.get(
  '/transactions',
  asyncHandler(async (req, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize || 25)));
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const academicYear = typeof req.query.academicYear === 'string' ? req.query.academicYear.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (search) {
      params.push(`%${search}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(bt.utr_no ILIKE ${p} OR u.student_code ILIKE ${p} OR u.mobile ILIKE ${p} OR sp.full_name_en ILIKE ${p})`
      );
    }
    if (academicYear && academicYear !== 'all') {
      params.push(academicYear);
      conditions.push(`bt.academic_year = $${params.length}`);
    }
    if (status && status !== 'all') {
      params.push(status);
      conditions.push(`bt.status = $${params.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const offset = (page - 1) * pageSize;

    const [countRes, rowsRes] = await Promise.all([
      pool.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total
         FROM bank_transactions bt
         JOIN users u ON u.id = bt.student_id
         JOIN student_profiles sp ON sp.user_id = u.id
         ${where}`,
        params
      ),
      pool.query(
        `SELECT bt.id, bt.student_id, bt.academic_year, bt.installment_label_mr, bt.installment_label_en,
                bt.txn_type, bt.sanctioned_paise, bt.disbursed_paise, bt.txn_date, bt.utr_no,
                bt.bank_name, bt.account_masked, bt.status, bt.remarks_mr, bt.remarks_en,
                u.student_code, u.mobile, sp.full_name_mr, sp.full_name_en
         FROM bank_transactions bt
         JOIN users u ON u.id = bt.student_id
         JOIN student_profiles sp ON sp.user_id = u.id
         ${where}
         ORDER BY bt.txn_date DESC, bt.id DESC
         LIMIT $${params.length + 1} OFFSET $${params.length + 2}`,
        [...params, pageSize, offset]
      ),
    ]);

    res.json({
      items: rowsRes.rows,
      total: countRes.rows[0]?.total ?? 0,
      page,
      pageSize,
    });
  })
);

const createTxnSchema = z.object({
  studentIdentifier: z.string().trim().min(2),
  academicYear: z.string().trim().min(4).max(16),
  installmentLabelMr: z.string().trim().min(1).max(120),
  installmentLabelEn: z.string().trim().min(1).max(120),
  txnType: z.enum(['credit', 'debit', 'adjustment']).default('credit'),
  sanctionedInr: z.number().nonnegative(),
  disbursedInr: z.number().nonnegative(),
  txnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  utrNo: z.string().trim().min(3).max(64),
  bankName: z.string().trim().max(120).default(''),
  accountMasked: z.string().trim().max(32).default(''),
  status: z.enum(['credited', 'pending', 'failed', 'reversed']).default('credited'),
  remarksMr: z.string().trim().max(400).default(''),
  remarksEn: z.string().trim().max(400).default(''),
});

adminRouter.post(
  '/transactions',
  asyncHandler(async (req, res) => {
    const data = createTxnSchema.parse(req.body);
    const uRes = await pool.query<{ id: number }>(
      `SELECT id FROM users WHERE role = 'student' AND (student_code = $1 OR mobile = $2) LIMIT 1`,
      [data.studentIdentifier, data.studentIdentifier.replace(/\D/g, '').slice(-10)]
    );
    const student = uRes.rows[0];
    if (!student) {
      res.status(404).json({ error: 'Student not found with that student code or mobile' });
      return;
    }

    const ins = await pool.query<{ id: number }>(
      `INSERT INTO bank_transactions (
         student_id, academic_year, installment_label_mr, installment_label_en, txn_type,
         sanctioned_paise, disbursed_paise, txn_date, utr_no, bank_name, account_masked,
         status, remarks_mr, remarks_en, created_by
       )
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       RETURNING id`,
      [
        student.id,
        data.academicYear,
        data.installmentLabelMr,
        data.installmentLabelEn,
        data.txnType,
        Math.round(data.sanctionedInr * 100),
        Math.round(data.disbursedInr * 100),
        data.txnDate,
        data.utrNo,
        data.bankName,
        data.accountMasked,
        data.status,
        data.remarksMr,
        data.remarksEn,
        req.user!.id,
      ]
    );
    await writeAuditLog(req.user!.id, 'CREATE_TRANSACTION', 'bank_transactions', ins.rows[0].id, {
      utrNo: data.utrNo,
    });

    res.status(201).json({ id: ins.rows[0].id });
  })
);

adminRouter.get(
  '/templates/students.xlsx',
  asyncHandler(async (_req, res) => {
    const buffer = await buildStudentsTemplateBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="swadhar-students-template.xlsx"');
    res.send(buffer);
  })
);

adminRouter.get(
  '/templates/transactions.xlsx',
  asyncHandler(async (_req, res) => {
    const buffer = await buildTransactionsTemplateBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="swadhar-transactions-template.xlsx"');
    res.send(buffer);
  })
);

adminRouter.post(
  '/import/students',
  spreadsheetUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Spreadsheet file (.xlsx or .csv) is required' });
      return;
    }
    const summary = await importStudentsFromSpreadsheet(req.file.buffer, req.file.originalname, req.user!.id);
    res.json(summary);
  })
);

adminRouter.post(
  '/import/transactions',
  spreadsheetUpload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      res.status(400).json({ error: 'Spreadsheet file (.xlsx or .csv) is required' });
      return;
    }
    const summary = await importTransactionsFromSpreadsheet(req.file.buffer, req.file.originalname, req.user!.id);
    res.json(summary);
  })
);

// --- Admin CMS: Portal Sections ---
const sectionSchema = z.object({
  titleMr: z.string().trim().min(1),
  titleEn: z.string().trim().min(1),
  subtitleMr: z.string().trim().optional().default(''),
  subtitleEn: z.string().trim().optional().default(''),
  bodyMr: z.string().trim().min(1),
  bodyEn: z.string().trim().min(1),
  noteMr: z.string().trim().optional().default(''),
  noteEn: z.string().trim().optional().default(''),
});

adminRouter.put(
  '/sections/:sectionKey',
  asyncHandler(async (req, res) => {
    const sectionKey = req.params.sectionKey.trim();
    const data = sectionSchema.parse(req.body);

    await pool.query(
      `INSERT INTO portal_sections (section_key, title_mr, title_en, subtitle_mr, subtitle_en, body_mr, body_en, note_mr, note_en, updated_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (section_key) DO UPDATE SET
         title_mr = EXCLUDED.title_mr,
         title_en = EXCLUDED.title_en,
         subtitle_mr = EXCLUDED.subtitle_mr,
         subtitle_en = EXCLUDED.subtitle_en,
         body_mr = EXCLUDED.body_mr,
         body_en = EXCLUDED.body_en,
         note_mr = EXCLUDED.note_mr,
         note_en = EXCLUDED.note_en,
         updated_by = EXCLUDED.updated_by,
         updated_at = NOW()`,
      [
        sectionKey,
        data.titleMr,
        data.titleEn,
        data.subtitleMr,
        data.subtitleEn,
        data.bodyMr,
        data.bodyEn,
        data.noteMr,
        data.noteEn,
        req.user!.id,
      ]
    );

    await writeAuditLog(req.user!.id, 'UPDATE_SECTION', 'portal_sections', sectionKey);
    res.json({ ok: true });
  })
);

// --- Admin CMS: Notices ---
const noticeSchema = z.object({
  categoryMr: z.string().trim().min(1).max(80),
  categoryEn: z.string().trim().min(1).max(80),
  titleMr: z.string().trim().min(1).max(240),
  titleEn: z.string().trim().min(1).max(240),
  bodyMr: z.string().trim().min(1),
  bodyEn: z.string().trim().min(1),
  isPinned: z.boolean().default(false),
  isActive: z.boolean().default(true),
});

adminRouter.get(
  '/notices',
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query('SELECT * FROM notices ORDER BY is_pinned DESC, published_at DESC');
    res.json(rows);
  })
);

adminRouter.post(
  '/notices',
  asyncHandler(async (req, res) => {
    const d = noticeSchema.parse(req.body);
    const { rows } = await pool.query(
      `INSERT INTO notices (category_mr, category_en, title_mr, title_en, body_mr, body_en, is_pinned, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [d.categoryMr, d.categoryEn, d.titleMr, d.titleEn, d.bodyMr, d.bodyEn, d.isPinned, d.isActive]
    );
    await writeAuditLog(req.user!.id, 'CREATE_NOTICE', 'notices', rows[0].id);
    res.status(201).json(rows[0]);
  })
);

adminRouter.put(
  '/notices/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const d = noticeSchema.parse(req.body);
    await pool.query(
      `UPDATE notices SET category_mr=$1, category_en=$2, title_mr=$3, title_en=$4, body_mr=$5, body_en=$6,
       is_pinned=$7, is_active=$8, updated_at=NOW() WHERE id=$9`,
      [d.categoryMr, d.categoryEn, d.titleMr, d.titleEn, d.bodyMr, d.bodyEn, d.isPinned, d.isActive, id]
    );
    await writeAuditLog(req.user!.id, 'UPDATE_NOTICE', 'notices', id);
    res.json({ ok: true });
  })
);

adminRouter.delete(
  '/notices/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await pool.query('DELETE FROM notices WHERE id = $1', [id]);
    await writeAuditLog(req.user!.id, 'DELETE_NOTICE', 'notices', id);
    res.json({ ok: true });
  })
);

// --- Admin CMS: FAQs ---
const faqSchema = z.object({
  questionMr: z.string().trim().min(1),
  questionEn: z.string().trim().min(1),
  answerMr: z.string().trim().min(1),
  answerEn: z.string().trim().min(1),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

adminRouter.get(
  '/faqs',
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query('SELECT * FROM faqs ORDER BY sort_order ASC, id ASC');
    res.json(rows);
  })
);

adminRouter.post(
  '/faqs',
  asyncHandler(async (req, res) => {
    const d = faqSchema.parse(req.body);
    const { rows } = await pool.query(
      `INSERT INTO faqs (question_mr, question_en, answer_mr, answer_en, sort_order, is_active)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
      [d.questionMr, d.questionEn, d.answerMr, d.answerEn, d.sortOrder, d.isActive]
    );
    await writeAuditLog(req.user!.id, 'CREATE_FAQ', 'faqs', rows[0].id);
    res.status(201).json(rows[0]);
  })
);

adminRouter.put(
  '/faqs/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const d = faqSchema.parse(req.body);
    await pool.query(
      `UPDATE faqs SET question_mr=$1, question_en=$2, answer_mr=$3, answer_en=$4, sort_order=$5, is_active=$6, updated_at=NOW()
       WHERE id=$7`,
      [d.questionMr, d.questionEn, d.answerMr, d.answerEn, d.sortOrder, d.isActive, id]
    );
    await writeAuditLog(req.user!.id, 'UPDATE_FAQ', 'faqs', id);
    res.json({ ok: true });
  })
);

adminRouter.delete(
  '/faqs/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await pool.query('DELETE FROM faqs WHERE id = $1', [id]);
    await writeAuditLog(req.user!.id, 'DELETE_FAQ', 'faqs', id);
    res.json({ ok: true });
  })
);

// --- Admin CMS: Government Resolutions (GR) & PDFs ---
const grSchema = z.object({
  titleMr: z.string().trim().min(1).max(260),
  titleEn: z.string().trim().min(1).max(260),
  grNumber: z.string().trim().max(100).optional().default(''),
  grDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal('')).default(''),
  descriptionMr: z.string().trim().optional().default(''),
  descriptionEn: z.string().trim().optional().default(''),
  tagMr: z.string().trim().max(60).default('लागू'),
  tagEn: z.string().trim().max(60).default('Active'),
  pdfUrl: z.string().trim().optional().default(''),
  isActive: z.boolean().default(true),
});

adminRouter.get(
  '/gr',
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query('SELECT * FROM government_resolutions ORDER BY gr_date DESC NULLS LAST, id DESC');
    res.json(rows);
  })
);

adminRouter.post(
  '/gr',
  asyncHandler(async (req, res) => {
    const d = grSchema.parse(req.body);
    const { rows } = await pool.query(
      `INSERT INTO government_resolutions
         (title_mr, title_en, gr_number, gr_date, description_mr, description_en, tag_mr, tag_en, pdf_url, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [
        d.titleMr,
        d.titleEn,
        d.grNumber || null,
        d.grDate || null,
        d.descriptionMr,
        d.descriptionEn,
        d.tagMr,
        d.tagEn,
        d.pdfUrl || null,
        d.isActive,
      ]
    );
    await writeAuditLog(req.user!.id, 'CREATE_GR', 'government_resolutions', rows[0].id);
    res.status(201).json(rows[0]);
  })
);

adminRouter.put(
  '/gr/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const d = grSchema.parse(req.body);
    await pool.query(
      `UPDATE government_resolutions
       SET title_mr=$1, title_en=$2, gr_number=$3, gr_date=$4, description_mr=$5, description_en=$6,
           tag_mr=$7, tag_en=$8, pdf_url=COALESCE(NULLIF($9, ''), pdf_url), is_active=$10, updated_at=NOW()
       WHERE id=$11`,
      [
        d.titleMr,
        d.titleEn,
        d.grNumber || null,
        d.grDate || null,
        d.descriptionMr,
        d.descriptionEn,
        d.tagMr,
        d.tagEn,
        d.pdfUrl || '',
        d.isActive,
        id,
      ]
    );
    await writeAuditLog(req.user!.id, 'UPDATE_GR', 'government_resolutions', id);
    res.json({ ok: true });
  })
);

adminRouter.post(
  '/gr/:id/pdf',
  pdfUpload.single('pdf'),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!req.file) {
      res.status(400).json({ error: 'PDF file is required' });
      return;
    }
    const publicPath = `/uploads/gr/${req.file.filename}`;
    await pool.query(
      `UPDATE government_resolutions SET pdf_filename = $1, pdf_url = $2, updated_at = NOW() WHERE id = $3`,
      [req.file.originalname, publicPath, id]
    );
    await writeAuditLog(req.user!.id, 'UPLOAD_GR_PDF', 'government_resolutions', id, {
      filename: req.file.originalname,
    });
    res.json({ pdfUrl: publicPath, pdfFilename: req.file.originalname });
  })
);

adminRouter.delete(
  '/gr/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    await pool.query('DELETE FROM government_resolutions WHERE id = $1', [id]);
    await writeAuditLog(req.user!.id, 'DELETE_GR', 'government_resolutions', id);
    res.json({ ok: true });
  })
);

adminRouter.get(
  '/audit-logs',
  asyncHandler(async (_req, res) => {
    const { rows } = await pool.query(
      `SELECT al.id, al.action, al.entity, al.entity_id, al.details_json, al.created_at,
              u.mobile AS actor_mobile, u.role AS actor_role
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.actor_id
       ORDER BY al.created_at DESC
       LIMIT 100`
    );
    res.json(rows);
  })
);
