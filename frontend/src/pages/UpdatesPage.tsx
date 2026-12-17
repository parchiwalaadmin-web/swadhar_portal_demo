import { useTranslation } from 'react-i18next';
import { pickLang } from '../components/Layout';
import { NoticeItem } from '../lib/api';

interface UpdatesPageProps {
  notices: NoticeItem[];
}

export function UpdatesPage({ notices }: UpdatesPageProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;

  return (
    <section aria-labelledby="updates-heading">
      <h2 id="updates-heading" className="section-title">
        {t('updates.title')}
      </h2>
      <p className="muted">{t('updates.subtitle')}</p>
      {notices.map((n) => (
        <article key={n.id} className="notice">
          <small>
            {pickLang(lang, n.category_mr, n.category_en)} •{' '}
            {new Date(n.published_at).toLocaleDateString(lang.startsWith('en') ? 'en-IN' : 'mr-IN')}
          </small>
          <h3>{pickLang(lang, n.title_mr, n.title_en)}</h3>
          <p>{pickLang(lang, n.body_mr, n.body_en)}</p>
        </article>
      ))}
    </section>
  );
}
