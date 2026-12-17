import { Router } from 'express';
import { pool } from '../db.js';
import { asyncHandler } from '../middleware/errorHandler.js';

export const publicRouter = Router();

publicRouter.get(
  '/health',
  asyncHandler(async (_req, res) => {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  })
);

publicRouter.get(
  '/portal-bundle',
  asyncHandler(async (_req, res) => {
    const [sectionsRes, pinnedNoticesRes, noticesRes, faqsRes, grRes] = await Promise.all([
      pool.query(
        `SELECT section_key, title_mr, title_en, subtitle_mr, subtitle_en, body_mr, body_en, note_mr, note_en, updated_at
         FROM portal_sections`
      ),
      pool.query(
        `SELECT id, category_mr, category_en, title_mr, title_en, body_mr, body_en, is_pinned, published_at
         FROM notices
         WHERE is_active = TRUE AND is_pinned = TRUE
         ORDER BY published_at DESC`
      ),
      pool.query(
        `SELECT id, category_mr, category_en, title_mr, title_en, body_mr, body_en, is_pinned, published_at
         FROM notices
         WHERE is_active = TRUE
         ORDER BY is_pinned DESC, published_at DESC`
      ),
      pool.query(
        `SELECT id, question_mr, question_en, answer_mr, answer_en, sort_order
         FROM faqs
         WHERE is_active = TRUE
         ORDER BY sort_order ASC, id ASC`
      ),
      pool.query(
        `SELECT id, title_mr, title_en, gr_number, gr_date, description_mr, description_en, tag_mr, tag_en, pdf_filename, pdf_url
         FROM government_resolutions
         WHERE is_active = TRUE
         ORDER BY gr_date DESC NULLS LAST, id DESC`
      ),
    ]);

    const sections: Record<string, unknown> = {};
    for (const row of sectionsRes.rows) {
      sections[row.section_key] = row;
    }

    res.json({
      sections,
      pinnedNotices: pinnedNoticesRes.rows,
      notices: noticesRes.rows,
      faqs: faqsRes.rows,
      governmentResolutions: grRes.rows,
    });
  })
);
