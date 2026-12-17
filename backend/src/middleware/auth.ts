import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { pool } from '../db.js';

export interface AuthUser {
  id: number;
  role: 'student' | 'admin';
  mobile: string;
  studentCode: string | null;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signAuthToken(user: AuthUser): string {
  return jwt.sign(
    {
      sub: String(user.id),
      role: user.role,
      mobile: user.mobile,
      studentCode: user.studentCode,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
  );
}

export function extractToken(req: Request): string | null {
  const cookieToken = req.cookies?.swadhar_token;
  if (typeof cookieToken === 'string' && cookieToken.length > 0) {
    return cookieToken;
  }
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const payload = jwt.verify(token, config.jwtSecret) as {
      sub: string;
      role: 'student' | 'admin';
      mobile: string;
      studentCode: string | null;
    };

    const { rows } = await pool.query<{ id: number; role: 'student' | 'admin'; mobile: string; student_code: string | null; is_active: boolean }>(
      'SELECT id, role, mobile, student_code, is_active FROM users WHERE id = $1',
      [Number(payload.sub)]
    );

    const dbUser = rows[0];
    if (!dbUser || !dbUser.is_active) {
      res.status(401).json({ error: 'Account inactive or not found' });
      return;
    }

    req.user = {
      id: dbUser.id,
      role: dbUser.role,
      mobile: dbUser.mobile,
      studentCode: dbUser.student_code,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session' });
  }
}

export function requireRole(role: 'student' | 'admin') {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (req.user.role !== role) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }
    next();
  };
}
