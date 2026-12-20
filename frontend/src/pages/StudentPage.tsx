import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { pickLang } from '../components/Layout';
import { AuthUser, BankTransaction, apiFetch, formatInr } from '../lib/api';

interface StudentPageProps {
  user: AuthUser | null;
  onLoginSuccess: (user: AuthUser) => void;
  onLogout: () => void;
}

interface StudentProfile {
  id: number;
  mobile: string;
  student_code: string;
  email: string | null;
  full_name_mr: string;
  full_name_en: string;
  category: string;
  alt_phone: string | null;
  address_mr: string | null;
  address_en: string | null;
  college_name_mr: string | null;
  college_name_en: string | null;
  course_name: string | null;
  current_academic_year: string;
  application_status: string;
  docs_status_json: Record<string, string>;
  bank_name: string | null;
  ifsc_code: string | null;
  account_masked: string | null;
}

interface YearSummary {
  academic_year: string;
  txn_count: number;
  total_sanctioned_paise: string;
  total_disbursed_paise: string;
}

interface StudentDashboardData {
  profile: StudentProfile;
  transactions: BankTransaction[];
  yearSummary: YearSummary[];
  availableYears: string[];
}

export function StudentPage({ user, onLoginSuccess, onLogout }: StudentPageProps) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;

  // Login form state
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Dashboard state
  const [subTab, setSubTab] = useState<'txns' | 'profile' | 'security'>('txns');
  const [yearFilter, setYearFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dashboard, setDashboard] = useState<StudentDashboardData | null>(null);
  const [loadingDash, setLoadingDash] = useState(false);

  // Profile edit state
  const [email, setEmail] = useState('');
  const [altPhone, setAltPhone] = useState('');
  const [addressMr, setAddressMr] = useState('');
  const [addressEn, setAddressEn] = useState('');
  const [profileMsg, setProfileMsg] = useState('');

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  const loadDashboard = useCallback(async () => {
    if (!user || user.role !== 'student') return;
    setLoadingDash(true);
    try {
      const qs = new URLSearchParams({
        academicYear: yearFilter,
        status: statusFilter,
      });
      const data = await apiFetch<StudentDashboardData>(`/api/student/dashboard?${qs}`);
      setDashboard(data);
      setEmail(data.profile.email || '');
      setAltPhone(data.profile.alt_phone || '');
      setAddressMr(data.profile.address_mr || '');
      setAddressEn(data.profile.address_en || '');
    } finally {
      setLoadingDash(false);
    }
  }, [user, yearFilter, statusFilter]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  useEffect(() => {
    if (user?.role === 'student' && user.mustChangePassword) {
      setSubTab('security');
    }
  }, [user]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mobile, password }),
      });
      if (res.user.role !== 'student') {
        setLoginError('Please use the Admin Panel to sign in with an administrator account.');
        return;
      }
      onLoginSuccess(res.user);
      setPassword('');
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setProfileMsg('');
    await apiFetch('/api/student/profile', {
      method: 'PATCH',
      body: JSON.stringify({ email, altPhone, addressMr, addressEn }),
    });
    setProfileMsg(t('student.profileSaved'));
    await loadDashboard();
  };

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    try {
      await apiFetch('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setPwMsg(t('student.passwordUpdated'));
      setCurrentPassword('');
      setNewPassword('');
      if (user) {
        onLoginSuccess({ ...user, mustChangePassword: false });
      }
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : 'Failed to change password');
    }
  };

  if (!user || user.role !== 'student') {
    return (
      <section aria-labelledby="student-login-heading">
        <h2 className="section-title">{t('student.title')}</h2>
        <div className="locked">
          <div style={{ fontSize: 25 }} aria-hidden="true">
            🔐
          </div>
          <div>
            <strong>{t('student.lockedTitle')}</strong>
            <div className="smallnote">{t('student.lockedNote')}</div>
          </div>
        </div>

        <div className="grid2">
          <div className="box">
            <h3 id="student-login-heading" style={{ marginTop: 0, color: 'var(--navy)' }}>
              {t('student.loginHeading')}
            </h3>
            <form onSubmit={handleLogin}>
              <div className="field">
                <label htmlFor="student-mobile">{t('student.mobileLabel')}</label>
                <input
                  id="student-mobile"
                  name="mobile"
                  type="text"
                  inputMode="tel"
                  autoComplete="username"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  required
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder={t('student.mobilePlaceholder')}
                />
              </div>

              <div className="field">
                <label htmlFor="student-password">{t('student.passwordLabel')}</label>
                <div className="password-row">
                  <input
                    id="student-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    enterKeyHint="done"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('student.passwordPlaceholder')}
                  />
                  <button
                    type="button"
                    className="btn secondary"
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? t('student.hidePassword') : t('student.showPassword')}
                  </button>
                </div>
              </div>

              {loginError && (
                <div className="result error" role="alert" style={{ marginBottom: 12 }}>
                  {loginError}
                </div>
              )}

              <button type="submit" className="btn" disabled={loggingIn}>
                {loggingIn ? t('student.loggingIn') : t('student.loginBtn')}
              </button>
              <p className="smallnote" style={{ marginTop: 10 }}>
                {t('student.demoHint')}
              </p>
            </form>
          </div>

          <div className="box login-guide">
            <figure className="mascot-figure">
              <img
                src="/swadhar-mitra.jpg"
                alt={t('home.mascotAlt')}
                width={156}
                height={156}
                loading="lazy"
                decoding="async"
              />
              <figcaption className="mascot-badge">{t('home.mascotName')}</figcaption>
            </figure>
            <h3 style={{ margin: '4px 0 0', color: 'var(--navy)' }}>{t('student.guideTitle')}</h3>
            <ul>
              <li>{t('student.guideItem1')}</li>
              <li>{t('student.guideItem2')}</li>
              <li>{t('student.guideItem3')}</li>
            </ul>
          </div>
        </div>
      </section>
    );
  }

  const profile = dashboard?.profile;
  const total3YrDisbursed =
    dashboard?.yearSummary.reduce((acc, y) => acc + Number(y.total_disbursed_paise || 0), 0) ?? 0;
  const total3YrTxns = dashboard?.yearSummary.reduce((acc, y) => acc + y.txn_count, 0) ?? 0;

  return (
    <section aria-labelledby="student-portal-heading">
      <div className="btn-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <div>
          <h2 id="student-portal-heading" className="section-title" style={{ marginBottom: 2 }}>
            {t('student.welcomeStudent')}{' '}
            {profile ? pickLang(lang, profile.full_name_mr, profile.full_name_en) : user.mobile}
          </h2>
          <div className="smallnote">
            {t('student.studentCode')}: <strong>{user.studentCode || '—'}</strong> •{' '}
            {profile?.college_name_mr || profile?.college_name_en
              ? pickLang(lang, profile.college_name_mr, profile.college_name_en)
              : ''}
          </div>
        </div>
        <button type="button" className="btn secondary no-print" onClick={onLogout}>
          {t('student.logoutBtn')}
        </button>
      </div>

      {user.mustChangePassword && (
        <div className="result warn" role="status" style={{ marginBottom: 14 }}>
          {t('student.mustChangeWarning')}
        </div>
      )}

      <div className="cards">
        <div className="card">
          <div className="smallnote">{t('student.appStatus')}</div>
          <h3>{t(`status.${profile?.application_status || 'pending'}`)}</h3>
        </div>
        <div className="card">
          <div className="smallnote">{t('student.currentYear')}</div>
          <h3>{profile?.current_academic_year || '—'}</h3>
        </div>
        <div className="card">
          <div className="smallnote">{t('student.totalDisbursed3Yr')}</div>
          <h3>{formatInr(total3YrDisbursed)}</h3>
        </div>
        <div className="card">
          <div className="smallnote">{t('student.totalTxns')}</div>
          <h3>{total3YrTxns}</h3>
        </div>
      </div>

      <div className="subnav no-print" role="group" aria-label={t('student.title')}>
        <button type="button" aria-pressed={subTab === 'txns'} onClick={() => setSubTab('txns')}>
          {t('student.tabTransactions')}
        </button>
        <button type="button" aria-pressed={subTab === 'profile'} onClick={() => setSubTab('profile')}>
          {t('student.tabProfile')}
        </button>
        <button type="button" aria-pressed={subTab === 'security'} onClick={() => setSubTab('security')}>
          {t('student.tabSecurity')}
        </button>
      </div>

      {subTab === 'txns' && (
        <div>
          {dashboard && dashboard.yearSummary.length > 0 && (
            <div className="box">
              <h3 style={{ marginTop: 0 }}>{t('student.yearSummaryTitle')}</h3>
              <div className="grid3">
                {dashboard.yearSummary.map((ys) => (
                  <div
                    key={ys.academic_year}
                    style={{
                      border: '1px solid var(--line)',
                      borderRadius: 10,
                      padding: 12,
                      background: '#f8fafd',
                    }}
                  >
                    <strong>{ys.academic_year}</strong>
                    <div className="smallnote">
                      {ys.txn_count} {t('student.totalTxns')}
                    </div>
                    <div style={{ marginTop: 4, fontWeight: 700, color: 'var(--green)' }}>
                      {formatInr(ys.total_disbursed_paise)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="box">
            <div className="btn-row no-print" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
              <div className="btn-row">
                <div>
                  <label htmlFor="txn-year-filter" className="smallnote" style={{ display: 'block' }}>
                    {t('student.filterYear')}
                  </label>
                  <select
                    id="txn-year-filter"
                    value={yearFilter}
                    onChange={(e) => setYearFilter(e.target.value)}
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #99acc0' }}
                  >
                    <option value="all">{t('student.allYears')}</option>
                    {(dashboard?.availableYears || []).map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="txn-status-filter" className="smallnote" style={{ display: 'block' }}>
                    {t('student.filterStatus')}
                  </label>
                  <select
                    id="txn-status-filter"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    style={{ padding: '8px 10px', borderRadius: 8, border: '1px solid #99acc0' }}
                  >
                    <option value="all">{t('student.allStatus')}</option>
                    <option value="credited">{t('status.credited')}</option>
                    <option value="pending">{t('status.pending')}</option>
                    <option value="failed">{t('status.failed')}</option>
                  </select>
                </div>
              </div>

              <div className="btn-row">
                <a
                  href={`/api/student/transactions/export.csv?academicYear=${encodeURIComponent(yearFilter)}`}
                  className="btn secondary sm"
                >
                  {t('student.exportCsv')}
                </a>
                <button type="button" className="btn sm" onClick={() => window.print()}>
                  {t('student.printStatement')}
                </button>
              </div>
            </div>

            {loadingDash ? (
              <p className="muted">Loading...</p>
            ) : !dashboard || dashboard.transactions.length === 0 ? (
              <p className="muted">{t('student.noTxns')}</p>
            ) : (
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="student-txn-caption"
                className="table-wrapper"
              >
                <table className="data-table">
                  <caption id="student-txn-caption" className="visually-hidden">
                    {t('student.tabTransactions')}
                  </caption>
                  <thead>
                    <tr>
                      <th>{t('student.colDate')}</th>
                      <th>{t('student.colYear')}</th>
                      <th>{t('student.colInstallment')}</th>
                      <th>{t('student.colSanctioned')}</th>
                      <th>{t('student.colDisbursed')}</th>
                      <th>{t('student.colUtr')}</th>
                      <th>{t('student.colBank')}</th>
                      <th>{t('student.colStatus')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dashboard.transactions.map((txn) => (
                      <tr key={txn.id}>
                        <th scope="row">{String(txn.txn_date).slice(0, 10)}</th>
                        <td data-label={t('student.colYear')}>{txn.academic_year}</td>
                        <td data-label={t('student.colInstallment')}>
                          <div>{pickLang(lang, txn.installment_label_mr, txn.installment_label_en)}</div>
                          {(txn.remarks_mr || txn.remarks_en) && (
                            <div className="smallnote">
                              {pickLang(lang, txn.remarks_mr, txn.remarks_en)}
                            </div>
                          )}
                        </td>
                        <td data-label={t('student.colSanctioned')}>{formatInr(txn.sanctioned_paise)}</td>
                        <td data-label={t('student.colDisbursed')} style={{ fontWeight: 700 }}>
                          {formatInr(txn.disbursed_paise)}
                        </td>
                        <td data-label={t('student.colUtr')}>
                          <code>{txn.utr_no}</code>
                        </td>
                        <td data-label={t('student.colBank')}>
                          {txn.bank_name || '—'} {txn.account_masked ? `(${txn.account_masked})` : ''}
                        </td>
                        <td data-label={t('student.colStatus')}>
                          <span
                            className={`tag ${
                              txn.status === 'credited'
                                ? 'ok'
                                : txn.status === 'pending'
                                  ? 'warn'
                                  : 'bad'
                            }`}
                          >
                            {t(`status.${txn.status}`)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'profile' && profile && (
        <div className="grid2">
          <div className="box">
            <h3 style={{ marginTop: 0 }}>{t('student.profileHeading')}</h3>
            <p className="smallnote">{t('student.verifiedNote')}</p>
            <dl style={{ margin: 0, display: 'grid', gap: 10 }}>
              <div>
                <dt className="smallnote">{t('student.nameMr')}</dt>
                <dd style={{ margin: 0, fontWeight: 600 }}>{profile.full_name_mr}</dd>
              </div>
              <div>
                <dt className="smallnote">{t('student.nameEn')}</dt>
                <dd style={{ margin: 0, fontWeight: 600 }}>{profile.full_name_en}</dd>
              </div>
              <div>
                <dt className="smallnote">{t('student.college')}</dt>
                <dd style={{ margin: 0 }}>
                  {pickLang(lang, profile.college_name_mr, profile.college_name_en) || '—'}
                </dd>
              </div>
              <div>
                <dt className="smallnote">{t('student.course')}</dt>
                <dd style={{ margin: 0 }}>{profile.course_name || '—'}</dd>
              </div>
              <div>
                <dt className="smallnote">{t('student.bankDetails')}</dt>
                <dd style={{ margin: 0 }}>
                  {profile.bank_name || '—'} • IFSC: {profile.ifsc_code || '—'} •{' '}
                  {profile.account_masked || '—'}
                </dd>
              </div>
              <div>
                <dt className="smallnote">{t('student.docsStatus')}</dt>
                <dd style={{ margin: '4px 0 0', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {Object.entries(profile.docs_status_json || {}).map(([doc, st]) => (
                    <span key={doc} className={`tag ${st === 'verified' ? 'ok' : 'warn'}`}>
                      {doc}: {t(`status.${st}`)}
                    </span>
                  ))}
                </dd>
              </div>
            </dl>
          </div>

          <div className="box">
            <h3 style={{ marginTop: 0 }}>{t('student.editableHeading')}</h3>
            <form onSubmit={handleProfileSave}>
              <div className="field">
                <label htmlFor="prof-email">{t('student.email')}</label>
                <input
                  id="prof-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="prof-altphone">{t('student.altPhone')}</label>
                <input
                  id="prof-altphone"
                  type="tel"
                  inputMode="numeric"
                  value={altPhone}
                  onChange={(e) => setAltPhone(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="prof-addrmr">{t('student.addressMr')}</label>
                <textarea
                  id="prof-addrmr"
                  rows={2}
                  value={addressMr}
                  onChange={(e) => setAddressMr(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="prof-addren">{t('student.addressEn')}</label>
                <textarea
                  id="prof-addren"
                  rows={2}
                  value={addressEn}
                  onChange={(e) => setAddressEn(e.target.value)}
                />
              </div>
              <button type="submit" className="btn">
                {t('student.saveProfile')}
              </button>
              {profileMsg && (
                <div className="result" role="status">
                  {profileMsg}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {subTab === 'security' && (
        <div className="box" style={{ maxWidth: 520 }}>
          <h3 style={{ marginTop: 0 }}>{t('student.tabSecurity')}</h3>
          <form onSubmit={handlePasswordChange}>
            <div className="field">
              <label htmlFor="pw-current">{t('student.currentPassword')}</label>
              <input
                id="pw-current"
                type="password"
                autoComplete="current-password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="pw-new">{t('student.newPassword')}</label>
              <input
                id="pw-new"
                type="password"
                autoComplete="new-password"
                minLength={6}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn">
              {t('student.updatePassword')}
            </button>
            {pwMsg && (
              <div className="result" role="status">
                {pwMsg}
              </div>
            )}
            {pwErr && (
              <div className="result error" role="alert">
                {pwErr}
              </div>
            )}
          </form>
        </div>
      )}
    </section>
  );
}
