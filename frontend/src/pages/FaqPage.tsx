import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pickLang } from '../components/Layout';
import { FaqItem } from '../lib/api';

interface FaqPageProps {
  faqs: FaqItem[];
}

export function FaqPage({ faqs }: FaqPageProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return faqs;
    return faqs.filter((item) => {
      const text = `${item.question_mr} ${item.question_en} ${item.answer_mr} ${item.answer_en}`.toLowerCase();
      return text.includes(q);
    });
  }, [faqs, query]);

  return (
    <section className="accordion" aria-labelledby="faq-heading">
      <h2 id="faq-heading" className="section-title">
        {t('faq.title')}
      </h2>
      <p className="muted">{t('faq.subtitle')}</p>

      <search>
        <div className="field">
          <label htmlFor="faq-search" className="visually-hidden">
            {t('faq.searchPlaceholder')}
          </label>
          <input
            id="faq-search"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('faq.searchPlaceholder')}
          />
        </div>
      </search>

      {filtered.length === 0 ? (
        <div className="box muted">{t('faq.empty')}</div>
      ) : (
        filtered.map((item) => (
          <details key={item.id}>
            <summary>{pickLang(lang, item.question_mr, item.question_en)}</summary>
            <div className="answer">{pickLang(lang, item.answer_mr, item.answer_en)}</div>
          </details>
        ))
      )}
    </section>
  );
}
