import bcrypt from 'bcryptjs';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { pool, writeAuditLog } from '../db.js';
import { requireAuth, signAuthToken } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const authRouter = Router();

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes.' },
});

const loginSchema = z.object({
  mobile: z.string().trim().min(10).max(15),
  password: z.string().min(4).max(128),
});

authRouter.post(
  '/login',
  loginLimiter,
  asyncHandler(async (req, res) => {
    const { mobile, password } = loginSchema.parse(req.body);
    const normalizedMobile = mobile.replace(/\D/g, '').slice(-10);

    const { rows } = await pool.query<{
      id: number;
      mobile: string;
      student_code: string | null;
      email: string | null;
      password_hash: string;
      role: 'student' | 'admin';
      preferred_lang: 'mr' | 'en';
      must_change_password: boolean;
      is_active: boolean;
    }>(
      `SELECT id, mobile, student_code, email, password_hash, role, preferred_lang, must_change_password, is_active
       FROM users
       WHERE mobile = $1 OR student_code = $2`,
      [normalizedMobile, mobile.trim()]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      res.status(401).json({ error: 'Invalid mobile number or password' });
      return;
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid mobile number or password' });
      return;
    }

    await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = $1', [user.id]);

    const token = signAuthToken({
      id: user.id,
      role: user.role,
      mobile: user.mobile,
      studentCode: user.student_code,
    });

    res.cookie('swadhar_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: config.cookieSecure,
      maxAge: 12 * 60 * 60 * 1000,
    });

    res.json({
      user: {
        id: user.id,
        mobile: user.mobile,
        studentCode: user.student_code,
        email: user.email,
        role: user.role,
        preferredLang: user.preferred_lang,
        mustChangePassword: user.must_change_password,
      },
    });
  })
);

authRouter.post('/logout', (_req, res) => {
  res.clearCookie('swadhar_token', { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure });
  res.json({ ok: true });
});

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { rows } = await pool.query(
      `SELECT u.id, u.mobile, u.student_code, u.email, u.role, u.preferred_lang, u.must_change_password, u.last_login_at,
              sp.full_name_mr, sp.full_name_en
       FROM users u
       LEFT JOIN student_profiles sp ON sp.user_id = u.id
       WHERE u.id = $1`,
      [req.user!.id]
    );
    const row = rows[0];
    if (!row) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({
      user: {
        id: row.id,
        mobile: row.mobile,
        studentCode: row.student_code,
        email: row.email,
        role: row.role,
        preferredLang: row.preferred_lang,
        mustChangePassword: row.must_change_password,
        lastLoginAt: row.last_login_at,
        fullNameMr: row.full_name_mr,
        fullNameEn: row.full_name_en,
      },
    });
  })
);

const langSchema = z.object({
  preferredLang: z.enum(['mr', 'en']),
});

authRouter.patch(
  '/language',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { preferredLang } = langSchema.parse(req.body);
    await pool.query('UPDATE users SET preferred_lang = $1, updated_at = NOW() WHERE id = $2', [
      preferredLang,
      req.user!.id,
    ]);
    res.json({ preferredLang });
  })
);

const changePasswordSchema = z.object({
  currentPassword: z.string().min(4).max(128),
  newPassword: z.string().min(6).max(128),
});

authRouter.post(
  '/change-password',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);

    const { rows } = await pool.query<{ password_hash: string }>(
      'SELECT password_hash FROM users WHERE id = $1',
      [req.user!.id]
    );
    const user = rows[0];
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const ok = await bcrypt.compare(currentPassword, user.password_hash);
    if (!ok) {
      res.status(400).json({ error: 'Current password is incorrect' });
      return;
    }

    const newHash = await bcrypt.hash(newPassword, 10);
    await pool.query(
      'UPDATE users SET password_hash = $1, must_change_password = FALSE, updated_at = NOW() WHERE id = $2',
      [newHash, req.user!.id]
    );
    await writeAuditLog(req.user!.id, 'CHANGE_PASSWORD', 'users', req.user!.id);

    res.json({ ok: true, mustChangePassword: false });
  })
);
