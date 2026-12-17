import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { AuthUser, PortalBundle, apiFetch } from './lib/api';
import { AdminPage } from './pages/AdminPage';
import { EligibilityPage } from './pages/EligibilityPage';
import { FaqPage } from './pages/FaqPage';
import { GrPage } from './pages/GrPage';
import { HomePage } from './pages/HomePage';
import { StudentPage } from './pages/StudentPage';
import { UpdatesPage } from './pages/UpdatesPage';

const EMPTY_BUNDLE: PortalBundle = {
  sections: {},
  pinnedNotices: [],
  notices: [],
  faqs: [],
  governmentResolutions: [],
};

export function App() {
  const { i18n } = useTranslation();
  const [bundle, setBundle] = useState<PortalBundle>(EMPTY_BUNDLE);
  const [user, setUser] = useState<AuthUser | null>(null);

  const loadBundle = useCallback(() => {
    apiFetch<PortalBundle>('/api/public/portal-bundle')
      .then(setBundle)
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadBundle();
    apiFetch<{ user: AuthUser }>('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        if (res.user.preferredLang) {
          i18n.changeLanguage(res.user.preferredLang);
        }
      })
      .catch(() => {
        setUser(null);
      });
  }, [loadBundle, i18n]);

  const handleLogout = async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
  };

  return (
    <BrowserRouter>
      <Layout sections={bundle.sections} user={user}>
        <Routes>
          <Route
            path="/"
            element={<HomePage sections={bundle.sections} pinnedNotices={bundle.pinnedNotices} />}
          />
          <Route path="/updates" element={<UpdatesPage notices={bundle.notices} />} />
          <Route path="/eligibility" element={<EligibilityPage />} />
          <Route path="/faq" element={<FaqPage faqs={bundle.faqs} />} />
          <Route path="/gr" element={<GrPage items={bundle.governmentResolutions} />} />
          <Route
            path="/student"
            element={
              <StudentPage
                user={user}
                onLoginSuccess={(u) => setUser(u)}
                onLogout={handleLogout}
              />
            }
          />
          <Route
            path="/admin"
            element={
              <AdminPage
                user={user}
                sections={bundle.sections}
                onLoginSuccess={(u) => setUser(u)}
                onLogout={handleLogout}
                onPortalRefresh={loadBundle}
              />
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;
