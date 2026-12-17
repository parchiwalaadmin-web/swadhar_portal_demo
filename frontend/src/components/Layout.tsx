import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, NavLink } from 'react-router-dom';
import { AuthUser, PortalSection, apiFetch } from '../lib/api';

interface LayoutProps {
  sections: Record<string, PortalSection>;
  user: AuthUser | null;
  children: ReactNode;
}

export function pickLang(
  lang: string,
  mr?: string | null,
  en?: string | null,
  fallback = ''
): string {
  const isEn = lang.startsWith('en');
  if (isEn) return en || mr || fallback;
  return mr || en || fallback;
}

export function Layout({ sections, user, children }: LayoutProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language.startsWith('en') ? 'en' : 'mr';

  const topbar = sections.topbar;
  const hero = sections.hero;
  const footer = sections.footer;

  const switchLang = async (target: 'mr' | 'en') => {
    await i18n.changeLanguage(target);
    if (user) {
      apiFetch('/api/auth/language', {
        method: 'PATCH',
        body: JSON.stringify({ preferredLang: target }),
      }).catch(() => {});
    }
  };

  return (
    <>
      <div className="topbar">
        <div className="topbar-inner">
          <span>{pickLang(lang, topbar?.title_mr, topbar?.title_en, t('topbar.defaultDept'))}</span>
          <div className="topbar-controls">
            <div className="lang-switch" role="group" aria-label={t('topbar.langLabel')}>
              <button
                type="button"
                aria-pressed={lang === 'mr'}
                onClick={() => switchLang('mr')}
              >
                {t('topbar.switchToMr')}
              </button>
              <button
                type="button"
                aria-pressed={lang === 'en'}
                onClick={() => switchLang('en')}
              >
                {t('topbar.switchToEn')}
              </button>
            </div>
            <Link to="/admin" className="topbar-admin-link">
              {user?.role === 'admin' ? t('nav.admin') : t('topbar.adminLink')}
            </Link>
          </div>
        </div>
      </div>

      <header className="hero">
        <div className="hero-inner">
          <div className="emblem" aria-hidden="true">
            🎓
          </div>
          <div>
            <h1>
              {pickLang(
                lang,
                hero?.title_mr,
                hero?.title_en,
                lang === 'mr' ? 'स्वाधार विद्यार्थी सेवा पोर्टल' : 'Swadhar Student Service Portal'
              )}
            </h1>
            <p>
              {pickLang(
                lang,
                hero?.subtitle_mr,
                hero?.subtitle_en,
                lang === 'mr'
                  ? 'भारतरत्न डॉ. बाबासाहेब आंबेडकर स्वाधार योजना'
                  : 'Bharatratna Dr. Babasaheb Ambedkar Swadhar Scheme'
              )}
            </p>
            <p>
              {pickLang(
                lang,
                hero?.body_mr,
                hero?.body_en,
                lang === 'mr'
                  ? 'योजनेची माहिती • पात्रता • प्रश्नोत्तरे • शासन निर्णय • विद्यार्थी सेवा'
                  : 'Scheme Info • Eligibility • FAQs • Govt. Resolutions • Student Bank Ledger'
              )}
            </p>
          </div>
        </div>
      </header>

      <main className="wrap">
        <nav className="nav" aria-label={t('nav.ariaLabel')}>
          <NavLink to="/" end>
            {t('nav.home')}
          </NavLink>
          <NavLink to="/updates">{t('nav.updates')}</NavLink>
          <NavLink to="/eligibility">{t('nav.eligibility')}</NavLink>
          <NavLink to="/faq">{t('nav.faq')}</NavLink>
          <NavLink to="/gr">{t('nav.gr')}</NavLink>
          <NavLink to="/student">{t('nav.student')}</NavLink>
          {user?.role === 'admin' && <NavLink to="/admin">{t('nav.admin')}</NavLink>}
        </nav>

        <div className="panel">{children}</div>

        <footer className="footer">
          <strong>
            {pickLang(
              lang,
              footer?.title_mr,
              footer?.title_en,
              lang === 'mr' ? 'स्वाधार विद्यार्थी सेवा पोर्टल' : 'Swadhar Student Service Portal'
            )}
          </strong>
          <br />
          {pickLang(
            lang,
            footer?.body_mr,
            footer?.body_en,
            lang === 'mr'
              ? 'ही माहिती व विद्यार्थी सेवा सुविधा आहे; अधिकृत शासकीय आदेशासाठी विभागीय कार्यालयाशी संपर्क साधावा.'
              : 'This is a student information & ledger portal; contact the department office for official sanction orders.'
          )}
        </footer>
      </main>
    </>
  );
}
