import { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export type AsyncRouteHandler = (req: Request, res: Response, next: NextFunction) => Promise<void>;

export function asyncHandler(fn: AsyncRouteHandler) {
  return (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  const pgErr = err as { code?: string; detail?: string; message?: string };
  if (pgErr?.code === '23505') {
    res.status(409).json({ error: 'Duplicate record exists', detail: pgErr.detail });
    return;
  }
  if (pgErr?.code === '23503') {
    res.status(400).json({ error: 'Referenced record not found' });
    return;
  }

  if (err instanceof Error && err.message.includes('Only PDF files')) {
    res.status(400).json({ error: err.message });
    return;
  }

  console.error('[API Error]', err);
  res.status(500).json({ error: 'Internal server error' });
}
