import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { NoticeItem, PortalSection } from '../lib/api';
import { pickLang } from '../components/Layout';

interface HomePageProps {
  sections: Record<string, PortalSection>;
  pinnedNotices: NoticeItem[];
}

export function HomePage({ sections, pinnedNotices }: HomePageProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const welcome = sections.welcome;

  return (
    <section aria-labelledby="home-welcome-heading">
      <div className="welcome">
        <div className="welcome-grid">
          <div className="welcome-copy">
            <h2 id="home-welcome-heading">
              {pickLang(
                lang,
                welcome?.title_mr,
                welcome?.title_en,
                lang.startsWith('en')
                  ? 'Welcome to the Swadhar Scheme Information Center'
                  : 'स्वाधार योजना माहिती केंद्रात आपले स्वागत आहे'
              )}
            </h2>
            <p>
              {pickLang(
                lang,
                welcome?.body_mr,
                welcome?.body_en,
                lang.startsWith('en')
                  ? 'Notices, preliminary eligibility criteria, FAQs, Government Resolutions, and 3-year student bank transactions are available here.'
                  : 'स्वाधार योजनेविषयी सूचना, प्राथमिक पात्रता निकष, वारंवार विचारले जाणारे प्रश्न, शासन निर्णय आणि मागील ३ वर्षांचे बँक व्यवहार येथे उपलब्ध आहेत.'
              )}
            </p>
            <p className="smallnote">
              {pickLang(
                lang,
                welcome?.note_mr,
                welcome?.note_en,
                lang.startsWith('en')
                  ? 'For official eligibility and benefits, relevant Government Resolutions and department notices are final.'
                  : 'अधिकृत पात्रता व लाभासाठी संबंधित शासन निर्णय आणि विभागाच्या अद्ययावत सूचनाच अंतिम मानाव्यात.'
              )}
            </p>
          </div>
          <figure className="mascot-figure">
            <img
              src="/swadhar-mitra.jpg"
              alt={t('home.mascotAlt')}
              width={176}
              height={176}
              decoding="async"
            />
            <figcaption className="mascot-badge">{t('home.mascotName')}</figcaption>
          </figure>
        </div>
      </div>

      <div className="cards">
        <Link to="/updates" className="card">
          <div className="ico" aria-hidden="true">
            📢
          </div>
          <h3>{t('home.cardUpdatesTitle')}</h3>
          <p>{t('home.cardUpdatesDesc')}</p>
        </Link>
        <Link to="/eligibility" className="card">
          <div className="ico" aria-hidden="true">
            ☑️
          </div>
          <h3>{t('home.cardEligibilityTitle')}</h3>
          <p>{t('home.cardEligibilityDesc')}</p>
        </Link>
        <Link to="/faq" className="card">
          <div className="ico" aria-hidden="true">
            ❓
          </div>
          <h3>{t('home.cardFaqTitle')}</h3>
          <p>{t('home.cardFaqDesc')}</p>
        </Link>
        <Link to="/student" className="card">
          <div className="ico" aria-hidden="true">
            🔒
          </div>
          <h3>{t('home.cardStudentTitle')}</h3>
          <p>{t('home.cardStudentDesc')}</p>
        </Link>
      </div>

      <h2 className="section-title">{t('home.importantNotices')}</h2>
      {pinnedNotices.map((n) => (
        <article key={n.id} className="notice">
          <small>{pickLang(lang, n.category_mr, n.category_en)}</small>
          <h3>{pickLang(lang, n.title_mr, n.title_en)}</h3>
          <p>{pickLang(lang, n.body_mr, n.body_en)}</p>
        </article>
      ))}
    </section>
  );
}
