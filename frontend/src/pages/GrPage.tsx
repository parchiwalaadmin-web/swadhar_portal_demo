import { useTranslation } from 'react-i18next';
import { pickLang } from '../components/Layout';
import { GrItem } from '../lib/api';

interface GrPageProps {
  items: GrItem[];
}

export function GrPage({ items }: GrPageProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;

  return (
    <section aria-labelledby="gr-heading">
      <h2 id="gr-heading" className="section-title">
        {t('gr.title')}
      </h2>
      <p className="muted">{t('gr.subtitle')}</p>

      {items.map((gr) => (
        <div key={gr.id} className="grrow">
          <div>
            <strong>{pickLang(lang, gr.title_mr, gr.title_en)}</strong>
            <div className="smallnote">
              {gr.gr_number ? `${t('gr.grNumber')}: ${gr.gr_number}` : ''}
              {gr.gr_number && gr.gr_date ? ' • ' : ''}
              {gr.gr_date ? `${t('gr.grDate')}: ${String(gr.gr_date).slice(0, 10)}` : ''}
            </div>
            {(gr.description_mr || gr.description_en) && (
              <div className="smallnote">{pickLang(lang, gr.description_mr, gr.description_en)}</div>
            )}
          </div>

          <div className="btn-row">
            <span className={`tag ${gr.pdf_url ? 'ok' : ''}`}>
              {pickLang(lang, gr.tag_mr, gr.tag_en)}
            </span>
            {gr.pdf_url ? (
              <a
                href={gr.pdf_url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn sm"
              >
                {t('gr.downloadPdf')}
              </a>
            ) : (
              <span className="tag warn">{t('gr.pendingPdf')}</span>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
