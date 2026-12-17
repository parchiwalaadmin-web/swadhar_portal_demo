import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import { Readable } from 'node:stream';
import { pool, withTransaction, writeAuditLog } from '../db.js';

export interface ImportSummary {
  totalRows: number;
  inserted: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; reason: string }>;
}

function cellToString(value: ExcelJS.CellValue): string {
  if (value == null) return '';
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text.trim();
    if ('result' in value && value.result != null) return String(value.result).trim();
    if (value instanceof Date) return value.toISOString().slice(0, 10);
  }
  return String(value).trim();
}

export async function readSpreadsheetRows(
  buffer: Buffer,
  filename: string
): Promise<Array<Record<string, string>>> {
  const workbook = new ExcelJS.Workbook();
  const ext = filename.toLowerCase();
  if (ext.endsWith('.csv')) {
    await workbook.csv.read(Readable.from(buffer));
  } else {
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  }

  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const headers: string[] = [];
  const rows: Array<Record<string, string>> = [];

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) {
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        headers[colNumber] = cellToString(cell.value).toLowerCase().replace(/\s+/g, '_');
      });
      return;
    }

    const record: Record<string, string> = {};
    let hasAnyValue = false;
    headers.forEach((key, colNumber) => {
      if (!key) return;
      const val = cellToString(row.getCell(colNumber).value);
      if (val) hasAnyValue = true;
      record[key] = val;
    });

    if (hasAnyValue) {
      rows.push(record);
    }
  });

  return rows;
}

export function normalizeMobile(raw: string): string {
  return raw.replace(/\D/g, '').slice(-10);
}

export function inrToPaise(raw: string): number {
  const num = Number(raw.replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0) return -1;
  return Math.round(num * 100);
}

export async function buildStudentsTemplateBuffer(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Students');
  ws.addRow([
    'student_code',
    'mobile',
    'full_name_mr',
    'full_name_en',
    'category',
    'college_name_mr',
    'college_name_en',
    'course_name',
    'current_academic_year',
    'application_status',
    'bank_name',
    'ifsc_code',
    'account_masked',
    'default_password',
  ]);
  ws.addRow([
    'SW2025001',
    '9876543210',
    'राहुल सुनील कांबळे',
    'Rahul Sunil Kamble',
    'SC',
    'शासकीय अभियांत्रिकी महाविद्यालय, पुणे',
    'Government College of Engineering, Pune',
    'B.Tech Computer',
    '2025-26',
    'approved',
    'State Bank of India',
    'SBIN0000454',
    'XXXX1234',
    'Swadhar@123',
  ]);
  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

export async function buildTransactionsTemplateBuffer(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('BankTransactions');
  ws.addRow([
    'student_code',
    'mobile',
    'academic_year',
    'installment_label_mr',
    'installment_label_en',
    'txn_type',
    'sanctioned_inr',
    'disbursed_inr',
    'txn_date',
    'utr_no',
    'bank_name',
    'account_masked',
    'status',
    'remarks_mr',
    'remarks_en',
  ]);
  ws.addRow([
    'SW2025001',
    '9876543210',
    '2025-26',
    'पहिला हप्ता (निवास व भोजन)',
    '1st Installment (Hostel & Mess)',
    'credit',
    '25500',
    '25500',
    '2025-11-18',
    'UTR202511180001',
    'State Bank of India',
    'XXXX1234',
    'credited',
    'पहिला हप्ता वर्ग केला',
    '1st installment credited via DBT',
  ]);
  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}

const VALID_APP_STATUS = new Set(['pending', 'under_review', 'approved', 'rejected', 'hold']);
const VALID_TXN_STATUS = new Set(['credited', 'pending', 'failed', 'reversed']);
const VALID_TXN_TYPE = new Set(['credit', 'debit', 'adjustment']);

export async function importStudentsFromSpreadsheet(
  buffer: Buffer,
  filename: string,
  actorId: number
): Promise<ImportSummary> {
  const rows = await readSpreadsheetRows(buffer, filename);
  const summary: ImportSummary = { totalRows: rows.length, inserted: 0, updated: 0, skipped: 0, errors: [] };

  // Cache password hashes per default password string to make 10,000-row imports fast
  const hashCache = new Map<string, string>();
  const getHash = async (plain: string): Promise<string> => {
    const existing = hashCache.get(plain);
    if (existing) return existing;
    const h = await bcrypt.hash(plain, 10);
    hashCache.set(plain, h);
    return h;
  };

  await withTransaction(async (client) => {
    for (let i = 0; i < rows.length; i++) {
      const rowNum = i + 2;
      const r = rows[i];
      const mobile = normalizeMobile(r.mobile || '');
      const studentCode = (r.student_code || '').trim();
      const fullNameEn = (r.full_name_en || r.full_name_mr || '').trim();
      const fullNameMr = (r.full_name_mr || r.full_name_en || '').trim();

      if (mobile.length !== 10 || !studentCode || !fullNameEn) {
        summary.skipped++;
        summary.errors.push({
          row: rowNum,
          reason: 'Missing valid 10-digit mobile, student_code, or full_name',
        });
        continue;
      }

      const appStatus = VALID_APP_STATUS.has(r.application_status) ? r.application_status : 'pending';
      const defaultPass = (r.default_password || mobile.slice(-6) || 'Swadhar@123').trim();
      const passwordHash = await getHash(defaultPass);

      const existingRes = await client.query<{ id: number }>(
        'SELECT id FROM users WHERE mobile = $1 OR student_code = $2 LIMIT 1',
        [mobile, studentCode]
      );

      let userId: number;
      if (existingRes.rows[0]) {
        userId = existingRes.rows[0].id;
        await client.query(
          `UPDATE users SET mobile = $1, student_code = $2, updated_at = NOW() WHERE id = $3`,
          [mobile, studentCode, userId]
        );
        summary.updated++;
      } else {
        const ins = await client.query<{ id: number }>(
          `INSERT INTO users (mobile, student_code, password_hash, role, preferred_lang, must_change_password)
           VALUES ($1, $2, $3, 'student', 'mr', TRUE)
           RETURNING id`,
          [mobile, studentCode, passwordHash]
        );
        userId = ins.rows[0].id;
        summary.inserted++;
      }

      await client.query(
        `INSERT INTO student_profiles (
           user_id, full_name_mr, full_name_en, category, college_name_mr, college_name_en,
           course_name, current_academic_year, application_status, bank_name, ifsc_code, account_masked
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         ON CONFLICT (user_id) DO UPDATE SET
           full_name_mr = EXCLUDED.full_name_mr,
           full_name_en = EXCLUDED.full_name_en,
           category = EXCLUDED.category,
           college_name_mr = COALESCE(NULLIF(EXCLUDED.college_name_mr, ''), student_profiles.college_name_mr),
           college_name_en = COALESCE(NULLIF(EXCLUDED.college_name_en, ''), student_profiles.college_name_en),
           course_name = COALESCE(NULLIF(EXCLUDED.course_name, ''), student_profiles.course_name),
           current_academic_year = EXCLUDED.current_academic_year,
           application_status = EXCLUDED.application_status,
           bank_name = COALESCE(NULLIF(EXCLUDED.bank_name, ''), student_profiles.bank_name),
           ifsc_code = COALESCE(NULLIF(EXCLUDED.ifsc_code, ''), student_profiles.ifsc_code),
           account_masked = COALESCE(NULLIF(EXCLUDED.account_masked, ''), student_profiles.account_masked),
           updated_at = NOW()`,
        [
          userId,
          fullNameMr,
          fullNameEn,
          r.category || 'SC',
          r.college_name_mr || '',
          r.college_name_en || '',
          r.course_name || '',
          r.current_academic_year || '2025-26',
          appStatus,
          r.bank_name || '',
          r.ifsc_code || '',
          r.account_masked || '',
        ]
      );
    }

    await writeAuditLog(
      actorId,
      'BULK_IMPORT_STUDENTS',
      'student_profiles',
      null,
      { filename, ...summary, errorsCount: summary.errors.length },
      client
    );
  });

  return summary;
}

export async function importTransactionsFromSpreadsheet(
  buffer: Buffer,
  filename: string,
  actorId: number
): Promise<ImportSummary> {
  const rows = await readSpreadsheetRows(buffer, filename);
  const summary: ImportSummary = { totalRows: rows.length, inserted: 0, updated: 0, skipped: 0, errors: [] };

  // Preload student code/mobile lookup map for fast O(1) resolution across large sheets
  const lookupRes = await pool.query<{ id: number; mobile: string; student_code: string | null }>(
    `SELECT id, mobile, student_code FROM users WHERE role = 'student'`
  );
  const byCode = new Map<string, number>();
  const byMobile = new Map<string, number>();
  for (const u of lookupRes.rows) {
    if (u.student_code) byCode.set(u.student_code, u.id);
    byMobile.set(u.mobile, u.id);
  }

  await withTransaction(async (client) => {
    for (let i = 0; i < rows.length; i++) {
      const rowNum = i + 2;
      const r = rows[i];

      const code = (r.student_code || '').trim();
      const mobile = normalizeMobile(r.mobile || '');
      const studentId = (code ? byCode.get(code) : undefined) ?? (mobile ? byMobile.get(mobile) : undefined);

      if (!studentId) {
        summary.skipped++;
        summary.errors.push({ row: rowNum, reason: `Student not found (code=${code}, mobile=${mobile})` });
        continue;
      }

      const utrNo = (r.utr_no || '').trim();
      const academicYear = (r.academic_year || '').trim();
      const txnDate = (r.txn_date || '').trim();
      const sanctionedPaise = inrToPaise(r.sanctioned_inr || '0');
      const disbursedPaise = inrToPaise(r.disbursed_inr || '0');

      if (!utrNo || !academicYear || !/^\d{4}-\d{2}-\d{2}$/.test(txnDate) || sanctionedPaise < 0 || disbursedPaise < 0) {
        summary.skipped++;
        summary.errors.push({ row: rowNum, reason: 'Invalid utr_no, academic_year, txn_date (YYYY-MM-DD), or amount' });
        continue;
      }

      const txnType = VALID_TXN_TYPE.has(r.txn_type) ? r.txn_type : 'credit';
      const status = VALID_TXN_STATUS.has(r.status) ? r.status : 'credited';
      const labelEn = (r.installment_label_en || r.installment_label_mr || 'Installment').trim();
      const labelMr = (r.installment_label_mr || r.installment_label_en || 'हप्ता').trim();

      const res = await client.query(
        `INSERT INTO bank_transactions (
           student_id, academic_year, installment_label_mr, installment_label_en, txn_type,
           sanctioned_paise, disbursed_paise, txn_date, utr_no, bank_name, account_masked,
           status, remarks_mr, remarks_en, created_by
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         ON CONFLICT (utr_no) DO NOTHING`,
        [
          studentId,
          academicYear,
          labelMr,
          labelEn,
          txnType,
          sanctionedPaise,
          disbursedPaise,
          txnDate,
          utrNo,
          r.bank_name || '',
          r.account_masked || '',
          status,
          r.remarks_mr || '',
          r.remarks_en || '',
          actorId,
        ]
      );

      if ((res.rowCount ?? 0) > 0) {
        summary.inserted++;
      } else {
        summary.skipped++;
        summary.errors.push({ row: rowNum, reason: `Duplicate utr_no ${utrNo}` });
      }
    }

    await writeAuditLog(
      actorId,
      'BULK_IMPORT_TRANSACTIONS',
      'bank_transactions',
      null,
      { filename, ...summary, errorsCount: summary.errors.length },
      client
    );
  });

  return summary;
}
