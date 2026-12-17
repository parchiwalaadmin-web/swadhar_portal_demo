import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '../components/ConfirmDialog';
import {
  AuthUser,
  BankTransaction,
  FaqItem,
  GrItem,
  NoticeItem,
  PortalSection,
  apiFetch,
  formatInr,
} from '../lib/api';

interface AdminPageProps {
  user: AuthUser | null;
  sections: Record<string, PortalSection>;
  onLoginSuccess: (user: AuthUser) => void;
  onLogout: () => void;
  onPortalRefresh: () => void;
}

interface AdminStats {
  students: {
    total_students: number;
    active_students: number;
    approved_students: number;
    pending_students: number;
  };
  transactions: {
    total_transactions: number;
    total_disbursed_paise: string;
  };
  yearBreakdown: Array<{
    academic_year: string;
    txn_count: number;
    disbursed_paise: string;
  }>;
}

interface StudentRow {
  id: number;
  mobile: string;
  student_code: string;
  is_active: boolean;
  full_name_mr: string;
  full_name_en: string;
  category: string;
  college_name_en: string;
  current_academic_year: string;
  application_status: string;
  bank_name: string;
  account_masked: string;
}

interface ImportResult {
  totalRows: number;
  inserted: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; reason: string }>;
}

interface AuditLogRow {
  id: number;
  action: string;
  entity: string;
  entity_id: string | null;
  details_json: Record<string, unknown>;
  created_at: string;
  actor_mobile: string | null;
}

export function AdminPage({ user, sections, onLoginSuccess, onLogout, onPortalRefresh }: AdminPageProps) {
  const { t } = useTranslation();

  // Admin Login
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Admin Tabs
  const [tab, setTab] = useState<'overview' | 'students' | 'txns' | 'cms' | 'audit'>('overview');

  // Overview & Imports
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [studentImportFile, setStudentImportFile] = useState<File | null>(null);
  const [txnImportFile, setTxnImportFile] = useState<File | null>(null);
  const [studentImportRes, setStudentImportRes] = useState<ImportResult | null>(null);
  const [txnImportRes, setTxnImportRes] = useState<ImportResult | null>(null);
  const [importing, setImporting] = useState<'students' | 'txns' | null>(null);

  // Students Paginated List
  const [studentSearch, setStudentSearch] = useState('');
  const [studentStatusFilter, setStudentStatusFilter] = useState('all');
  const [studentPage, setStudentPage] = useState(1);
  const [studentsData, setStudentsData] = useState<{ items: StudentRow[]; total: number }>({
    items: [],
    total: 0,
  });

  // Add Student Modal
  const addStudentDialogRef = useRef<HTMLDialogElement>(null);
  const [newStudent, setNewStudent] = useState({
    mobile: '',
    studentCode: '',
    fullNameMr: '',
    fullNameEn: '',
    category: 'SC',
    collegeNameMr: '',
    collegeNameEn: '',
    courseName: '',
    applicationStatus: 'pending',
    bankName: '',
    ifscCode: '',
    accountMasked: '',
  });

  // Transactions Paginated List
  const [txnSearch, setTxnSearch] = useState('');
  const [txnYearFilter, setTxnYearFilter] = useState('all');
  const [txnPage, setTxnPage] = useState(1);
  const [txnsData, setTxnsData] = useState<{ items: BankTransaction[]; total: number }>({
    items: [],
    total: 0,
  });
  const addTxnDialogRef = useRef<HTMLDialogElement>(null);
  const [newTxn, setNewTxn] = useState({
    studentIdentifier: '',
    academicYear: '2025-26',
    installmentLabelMr: 'निवास व भोजन हप्ता',
    installmentLabelEn: 'Hostel & Mess Installment',
    sanctionedInr: '15000',
    disbursedInr: '15000',
    txnDate: new Date().toISOString().slice(0, 10),
    utrNo: '',
    bankName: '',
    accountMasked: '',
    status: 'credited',
  });

  // CMS State
  const [cmsSectionKey, setCmsSectionKey] = useState('welcome');
  const [cmsForm, setCmsForm] = useState({
    titleMr: '',
    titleEn: '',
    subtitleMr: '',
    subtitleEn: '',
    bodyMr: '',
    bodyEn: '',
    noteMr: '',
    noteEn: '',
  });
  const [cmsSavedMsg, setCmsSavedMsg] = useState('');
  const [notices, setNotices] = useState<NoticeItem[]>([]);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [grs, setGrs] = useState<GrItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);

  const [newNotice, setNewNotice] = useState({
    categoryMr: 'सूचना',
    categoryEn: 'Notice',
    titleMr: '',
    titleEn: '',
    bodyMr: '',
    bodyEn: '',
    isPinned: true,
    isActive: true,
  });

  const [newFaq, setNewFaq] = useState({
    questionMr: '',
    questionEn: '',
    answerMr: '',
    answerEn: '',
    sortOrder: 10,
    isActive: true,
  });

  const [newGr, setNewGr] = useState({
    titleMr: '',
    titleEn: '',
    grNumber: '',
    grDate: '',
    descriptionMr: '',
    descriptionEn: '',
    tagMr: 'लागू',
    tagEn: 'Active',
    pdfUrl: '',
    isActive: true,
  });

  const [confirmDelete, setConfirmDelete] = useState<{
    open: boolean;
    type: 'notice' | 'faq' | 'gr';
    id: number;
  } | null>(null);

  const loadStats = useCallback(async () => {
    const data = await apiFetch<AdminStats>('/api/admin/stats');
    setStats(data);
  }, []);

  const loadStudents = useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(studentPage),
      pageSize: '20',
      search: studentSearch,
      status: studentStatusFilter,
    });
    const data = await apiFetch<{ items: StudentRow[]; total: number }>(`/api/admin/students?${qs}`);
    setStudentsData(data);
  }, [studentPage, studentSearch, studentStatusFilter]);

  const loadTransactions = useCallback(async () => {
    const qs = new URLSearchParams({
      page: String(txnPage),
      pageSize: '25',
      search: txnSearch,
      academicYear: txnYearFilter,
    });
    const data = await apiFetch<{ items: BankTransaction[]; total: number }>(
      `/api/admin/transactions?${qs}`
    );
    setTxnsData(data);
  }, [txnPage, txnSearch, txnYearFilter]);

  const loadCms = useCallback(async () => {
    const [n, f, g] = await Promise.all([
      apiFetch<NoticeItem[]>('/api/admin/notices'),
      apiFetch<FaqItem[]>('/api/admin/faqs'),
      apiFetch<GrItem[]>('/api/admin/gr'),
    ]);
    setNotices(n);
    setFaqs(f);
    setGrs(g);
  }, []);

  const loadAudit = useCallback(async () => {
    const logs = await apiFetch<AuditLogRow[]>('/api/admin/audit-logs');
    setAuditLogs(logs);
  }, []);

  useEffect(() => {
    if (user?.role !== 'admin') return;
    if (tab === 'overview') loadStats();
    if (tab === 'students') loadStudents();
    if (tab === 'txns') loadTransactions();
    if (tab === 'cms') loadCms();
    if (tab === 'audit') loadAudit();
  }, [user, tab, loadStats, loadStudents, loadTransactions, loadCms, loadAudit]);

  useEffect(() => {
    const sec = sections[cmsSectionKey];
    if (sec) {
      setCmsForm({
        titleMr: sec.title_mr || '',
        titleEn: sec.title_en || '',
        subtitleMr: sec.subtitle_mr || '',
        subtitleEn: sec.subtitle_en || '',
        bodyMr: sec.body_mr || '',
        bodyEn: sec.body_en || '',
        noteMr: sec.note_mr || '',
        noteEn: sec.note_en || '',
      });
    }
  }, [cmsSectionKey, sections]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoggingIn(true);
    try {
      const res = await apiFetch<{ user: AuthUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ mobile, password }),
      });
      if (res.user.role !== 'admin') {
        setLoginError('Administrator access required.');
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

  const handleSpreadsheetImport = async (kind: 'students' | 'transactions') => {
    const file = kind === 'students' ? studentImportFile : txnImportFile;
    if (!file) return;
    setImporting(kind === 'students' ? 'students' : 'txns');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch<ImportResult>(`/api/admin/import/${kind}`, {
        method: 'POST',
        body: formData,
      });
      if (kind === 'students') setStudentImportRes(res);
      else setTxnImportRes(res);
      await loadStats();
    } finally {
      setImporting(null);
    }
  };

  const handleCreateStudent = async (e: FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/students', {
      method: 'POST',
      body: JSON.stringify(newStudent),
    });
    addStudentDialogRef.current?.close();
    setNewStudent({
      mobile: '',
      studentCode: '',
      fullNameMr: '',
      fullNameEn: '',
      category: 'SC',
      collegeNameMr: '',
      collegeNameEn: '',
      courseName: '',
      applicationStatus: 'pending',
      bankName: '',
      ifscCode: '',
      accountMasked: '',
    });
    await loadStudents();
  };

  const handleStatusChange = async (id: number, applicationStatus: string) => {
    await apiFetch(`/api/admin/students/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ applicationStatus }),
    });
    await loadStudents();
  };

  const handleCreateTxn = async (e: FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/transactions', {
      method: 'POST',
      body: JSON.stringify({
        ...newTxn,
        sanctionedInr: Number(newTxn.sanctionedInr),
        disbursedInr: Number(newTxn.disbursedInr),
      }),
    });
    addTxnDialogRef.current?.close();
    setNewTxn((prev) => ({ ...prev, utrNo: '' }));
    await loadTransactions();
  };

  const handleSaveSection = async (e: FormEvent) => {
    e.preventDefault();
    setCmsSavedMsg('');
    await apiFetch(`/api/admin/sections/${cmsSectionKey}`, {
      method: 'PUT',
      body: JSON.stringify(cmsForm),
    });
    setCmsSavedMsg('Updated!');
    onPortalRefresh();
  };

  const handleCreateNotice = async (e: FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/notices', { method: 'POST', body: JSON.stringify(newNotice) });
    setNewNotice((p) => ({ ...p, titleMr: '', titleEn: '', bodyMr: '', bodyEn: '' }));
    await loadCms();
    onPortalRefresh();
  };

  const handleCreateFaq = async (e: FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/faqs', { method: 'POST', body: JSON.stringify(newFaq) });
    setNewFaq((p) => ({ ...p, questionMr: '', questionEn: '', answerMr: '', answerEn: '' }));
    await loadCms();
    onPortalRefresh();
  };

  const handleCreateGr = async (e: FormEvent) => {
    e.preventDefault();
    await apiFetch('/api/admin/gr', { method: 'POST', body: JSON.stringify(newGr) });
    setNewGr((p) => ({
      ...p,
      titleMr: '',
      titleEn: '',
      grNumber: '',
      descriptionMr: '',
      descriptionEn: '',
      pdfUrl: '',
    }));
    await loadCms();
    onPortalRefresh();
  };

  const handleGrPdfUpload = async (grId: number, file: File | undefined) => {
    if (!file) return;
    const fd = new FormData();
    fd.append('pdf', file);
    await apiFetch(`/api/admin/gr/${grId}/pdf`, { method: 'POST', body: fd });
    await loadCms();
    onPortalRefresh();
  };

  const executeConfirmDelete = async () => {
    if (!confirmDelete) return;
    const { type, id } = confirmDelete;
    const endpoint = type === 'notice' ? 'notices' : type === 'faq' ? 'faqs' : 'gr';
    await apiFetch(`/api/admin/${endpoint}/${id}`, { method: 'DELETE' });
    setConfirmDelete(null);
    await loadCms();
    onPortalRefresh();
  };

  if (!user || user.role !== 'admin') {
    return (
      <section aria-labelledby="admin-login-heading">
        <h2 className="section-title">{t('admin.title')}</h2>
        <div className="box" style={{ maxWidth: 480 }}>
          <h3 id="admin-login-heading" style={{ marginTop: 0 }}>
            {t('admin.loginHeading')}
          </h3>
          <form onSubmit={handleLogin}>
            <div className="field">
              <label htmlFor="admin-mobile">{t('student.mobileLabel')}</label>
              <input
                id="admin-mobile"
                type="tel"
                autoComplete="username"
                required
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="admin-password">{t('student.passwordLabel')}</label>
              <input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            {loginError && (
              <div className="result error" role="alert" style={{ marginBottom: 12 }}>
                {loginError}
              </div>
            )}
            <button type="submit" className="btn" disabled={loggingIn}>
              {t('student.loginBtn')}
            </button>
            <p className="smallnote" style={{ marginTop: 10 }}>
              {t('admin.demoHint')}
            </p>
          </form>
        </div>
      </section>
    );
  }

  return (
    <section aria-labelledby="admin-dashboard-heading">
      <div className="btn-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
        <h2 id="admin-dashboard-heading" className="section-title" style={{ margin: 0 }}>
          {t('admin.title')}
        </h2>
        <button type="button" className="btn secondary" onClick={onLogout}>
          {t('student.logoutBtn')}
        </button>
      </div>

      <div className="subnav" role="group" aria-label={t('admin.title')}>
        <button type="button" aria-pressed={tab === 'overview'} onClick={() => setTab('overview')}>
          {t('admin.tabOverview')}
        </button>
        <button type="button" aria-pressed={tab === 'students'} onClick={() => setTab('students')}>
          {t('admin.tabStudents')}
        </button>
        <button type="button" aria-pressed={tab === 'txns'} onClick={() => setTab('txns')}>
          {t('admin.tabTransactions')}
        </button>
        <button type="button" aria-pressed={tab === 'cms'} onClick={() => setTab('cms')}>
          {t('admin.tabCms')}
        </button>
        <button type="button" aria-pressed={tab === 'audit'} onClick={() => setTab('audit')}>
          {t('admin.tabAudit')}
        </button>
      </div>

      {tab === 'overview' && (
        <div>
          <div className="cards">
            <div className="card">
              <div className="smallnote">{t('admin.statStudents')}</div>
              <h3>{stats?.students.total_students ?? '—'}</h3>
            </div>
            <div className="card">
              <div className="smallnote">{t('admin.statApproved')}</div>
              <h3>{stats?.students.approved_students ?? '—'}</h3>
            </div>
            <div className="card">
              <div className="smallnote">{t('admin.statTxns')}</div>
              <h3>{stats?.transactions.total_transactions ?? '—'}</h3>
            </div>
            <div className="card">
              <div className="smallnote">{t('admin.statDisbursed')}</div>
              <h3>{formatInr(stats?.transactions.total_disbursed_paise ?? 0)}</h3>
            </div>
          </div>

          <div className="grid2">
            <div className="box">
              <h3 style={{ marginTop: 0 }}>{t('admin.importStudentsTitle')}</h3>
              <div className="btn-row" style={{ marginBottom: 10 }}>
                <a href="/api/admin/templates/students.xlsx" className="btn secondary sm">
                  {t('admin.downloadTemplate')}
                </a>
              </div>
              <div className="field">
                <label htmlFor="import-students-file">Excel (.xlsx) / CSV</label>
                <input
                  id="import-students-file"
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(e) => setStudentImportFile(e.target.files?.[0] || null)}
                />
              </div>
              <button
                type="button"
                className="btn"
                disabled={!studentImportFile || importing === 'students'}
                onClick={() => handleSpreadsheetImport('students')}
              >
                {t('admin.uploadAndImport')}
              </button>
              {studentImportRes && (
                <div className="result" role="status">
                  Total: {studentImportRes.totalRows} | Inserted: {studentImportRes.inserted} | Updated:{' '}
                  {studentImportRes.updated} | Skipped: {studentImportRes.skipped}
                </div>
              )}
            </div>

            <div className="box">
              <h3 style={{ marginTop: 0 }}>{t('admin.importTxnsTitle')}</h3>
              <div className="btn-row" style={{ marginBottom: 10 }}>
                <a href="/api/admin/templates/transactions.xlsx" className="btn secondary sm">
                  {t('admin.downloadTemplate')}
                </a>
              </div>
              <div className="field">
                <label htmlFor="import-txns-file">Excel (.xlsx) / CSV</label>
                <input
                  id="import-txns-file"
                  type="file"
                  accept=".xlsx,.csv"
                  onChange={(e) => setTxnImportFile(e.target.files?.[0] || null)}
                />
              </div>
              <button
                type="button"
                className="btn"
                disabled={!txnImportFile || importing === 'txns'}
                onClick={() => handleSpreadsheetImport('transactions')}
              >
                {t('admin.uploadAndImport')}
              </button>
              {txnImportRes && (
                <div className="result" role="status">
                  Total: {txnImportRes.totalRows} | Inserted: {txnImportRes.inserted} | Skipped:{' '}
                  {txnImportRes.skipped}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'students' && (
        <div className="box">
          <div className="btn-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            <search>
              <div className="btn-row">
                <input
                  type="search"
                  placeholder={t('admin.searchStudent')}
                  value={studentSearch}
                  onChange={(e) => {
                    setStudentPage(1);
                    setStudentSearch(e.target.value);
                  }}
                  style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid #99acc0', minWidth: 240 }}
                />
                <select
                  value={studentStatusFilter}
                  onChange={(e) => {
                    setStudentPage(1);
                    setStudentStatusFilter(e.target.value);
                  }}
                  style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid #99acc0' }}
                >
                  <option value="all">{t('student.allStatus')}</option>
                  <option value="approved">{t('status.approved')}</option>
                  <option value="pending">{t('status.pending')}</option>
                  <option value="under_review">{t('status.under_review')}</option>
                  <option value="hold">{t('status.hold')}</option>
                  <option value="rejected">{t('status.rejected')}</option>
                </select>
              </div>
            </search>
            <button
              type="button"
              className="btn sm"
              onClick={() => addStudentDialogRef.current?.showModal()}
            >
              {t('admin.addStudent')}
            </button>
          </div>

          <div tabIndex={0} role="region" aria-label={t('admin.tabStudents')} className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('student.studentCode')}</th>
                  <th>Mobile</th>
                  <th>{t('student.nameMr')} / EN</th>
                  <th>{t('student.college')}</th>
                  <th>{t('student.appStatus')}</th>
                  <th>{t('student.bankDetails')}</th>
                </tr>
              </thead>
              <tbody>
                {studentsData.items.map((s) => (
                  <tr key={s.id}>
                    <th scope="row">{s.student_code}</th>
                    <td data-label="Mobile">{s.mobile}</td>
                    <td data-label="Name">
                      <div>{s.full_name_mr}</div>
                      <div className="smallnote">{s.full_name_en}</div>
                    </td>
                    <td data-label="College">{s.college_name_en || '—'}</td>
                    <td data-label="Status">
                      <select
                        value={s.application_status}
                        onChange={(e) => handleStatusChange(s.id, e.target.value)}
                        style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd7e3' }}
                      >
                        <option value="pending">{t('status.pending')}</option>
                        <option value="under_review">{t('status.under_review')}</option>
                        <option value="approved">{t('status.approved')}</option>
                        <option value="hold">{t('status.hold')}</option>
                        <option value="rejected">{t('status.rejected')}</option>
                      </select>
                    </td>
                    <td data-label="Bank">
                      {s.bank_name || '—'} {s.account_masked ? `(${s.account_masked})` : ''}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="btn-row" style={{ justifyContent: 'space-between', marginTop: 12 }}>
            <span className="smallnote">
              {t('admin.page')} {studentPage} • Total: {studentsData.total}
            </span>
            <div className="btn-row">
              <button
                type="button"
                className="btn secondary sm"
                disabled={studentPage <= 1}
                onClick={() => setStudentPage((p) => p - 1)}
              >
                {t('admin.prev')}
              </button>
              <button
                type="button"
                className="btn secondary sm"
                disabled={studentPage * 20 >= studentsData.total}
                onClick={() => setStudentPage((p) => p + 1)}
              >
                {t('admin.next')}
              </button>
            </div>
          </div>

          <dialog ref={addStudentDialogRef} className="modal" aria-labelledby="add-student-title">
            <h1 id="add-student-title" style={{ marginTop: 0, fontSize: '1.2rem' }}>
              {t('admin.addStudent')}
            </h1>
            <form onSubmit={handleCreateStudent}>
              <div className="grid2">
                <div className="field">
                  <label htmlFor="ns-code">Student Code</label>
                  <input
                    id="ns-code"
                    required
                    value={newStudent.studentCode}
                    onChange={(e) => setNewStudent((p) => ({ ...p, studentCode: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ns-mob">Mobile (10 digits)</label>
                  <input
                    id="ns-mob"
                    required
                    pattern="\d{10}"
                    value={newStudent.mobile}
                    onChange={(e) => setNewStudent((p) => ({ ...p, mobile: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ns-nmr">Full Name (Marathi)</label>
                  <input
                    id="ns-nmr"
                    required
                    value={newStudent.fullNameMr}
                    onChange={(e) => setNewStudent((p) => ({ ...p, fullNameMr: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ns-nen">Full Name (English)</label>
                  <input
                    id="ns-nen"
                    required
                    value={newStudent.fullNameEn}
                    onChange={(e) => setNewStudent((p) => ({ ...p, fullNameEn: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ns-bank">Bank Name</label>
                  <input
                    id="ns-bank"
                    value={newStudent.bankName}
                    onChange={(e) => setNewStudent((p) => ({ ...p, bankName: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ns-acc">Masked Account (e.g. XXXX1234)</label>
                  <input
                    id="ns-acc"
                    value={newStudent.accountMasked}
                    onChange={(e) => setNewStudent((p) => ({ ...p, accountMasked: e.target.value }))}
                  />
                </div>
              </div>
              <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => addStudentDialogRef.current?.close()}
                >
                  {t('admin.cancel')}
                </button>
                <button type="submit" className="btn">
                  {t('admin.save')}
                </button>
              </div>
            </form>
          </dialog>
        </div>
      )}

      {tab === 'txns' && (
        <div className="box">
          <div className="btn-row" style={{ justifyContent: 'space-between', marginBottom: 12 }}>
            <search>
              <div className="btn-row">
                <input
                  type="search"
                  placeholder={t('admin.searchTxn')}
                  value={txnSearch}
                  onChange={(e) => {
                    setTxnPage(1);
                    setTxnSearch(e.target.value);
                  }}
                  style={{ padding: '9px 12px', borderRadius: 8, border: '1px solid #99acc0', minWidth: 240 }}
                />
                <select
                  value={txnYearFilter}
                  onChange={(e) => {
                    setTxnPage(1);
                    setTxnYearFilter(e.target.value);
                  }}
                  style={{ padding: '9px 10px', borderRadius: 8, border: '1px solid #99acc0' }}
                >
                  <option value="all">{t('student.allYears')}</option>
                  <option value="2025-26">2025-26</option>
                  <option value="2024-25">2024-25</option>
                  <option value="2023-24">2023-24</option>
                </select>
              </div>
            </search>
            <button type="button" className="btn sm" onClick={() => addTxnDialogRef.current?.showModal()}>
              {t('admin.addTxn')}
            </button>
          </div>

          <div tabIndex={0} role="region" aria-label={t('admin.tabTransactions')} className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{t('student.colDate')}</th>
                  <th>{t('student.studentCode')}</th>
                  <th>{t('student.colYear')}</th>
                  <th>{t('student.colInstallment')}</th>
                  <th>{t('student.colDisbursed')}</th>
                  <th>{t('student.colUtr')}</th>
                  <th>{t('student.colStatus')}</th>
                </tr>
              </thead>
              <tbody>
                {txnsData.items.map((tx) => (
                  <tr key={tx.id}>
                    <th scope="row">{String(tx.txn_date).slice(0, 10)}</th>
                    <td data-label="Student">
                      <div>{tx.student_code}</div>
                      <div className="smallnote">{tx.full_name_en}</div>
                    </td>
                    <td data-label="Year">{tx.academic_year}</td>
                    <td data-label="Installment">{tx.installment_label_mr}</td>
                    <td data-label="Disbursed">{formatInr(tx.disbursed_paise)}</td>
                    <td data-label="UTR">
                      <code>{tx.utr_no}</code>
                    </td>
                    <td data-label="Status">
                      <span className={`tag ${tx.status === 'credited' ? 'ok' : 'warn'}`}>
                        {t(`status.${tx.status}`)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="btn-row" style={{ justifyContent: 'space-between', marginTop: 12 }}>
            <span className="smallnote">
              {t('admin.page')} {txnPage} • Total: {txnsData.total}
            </span>
            <div className="btn-row">
              <button
                type="button"
                className="btn secondary sm"
                disabled={txnPage <= 1}
                onClick={() => setTxnPage((p) => p - 1)}
              >
                {t('admin.prev')}
              </button>
              <button
                type="button"
                className="btn secondary sm"
                disabled={txnPage * 25 >= txnsData.total}
                onClick={() => setTxnPage((p) => p + 1)}
              >
                {t('admin.next')}
              </button>
            </div>
          </div>

          <dialog ref={addTxnDialogRef} className="modal" aria-labelledby="add-txn-title">
            <h1 id="add-txn-title" style={{ marginTop: 0, fontSize: '1.2rem' }}>
              {t('admin.addTxn')}
            </h1>
            <form onSubmit={handleCreateTxn}>
              <div className="grid2">
                <div className="field">
                  <label htmlFor="nt-sid">Student Code or Mobile</label>
                  <input
                    id="nt-sid"
                    required
                    value={newTxn.studentIdentifier}
                    onChange={(e) => setNewTxn((p) => ({ ...p, studentIdentifier: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nt-yr">Academic Year</label>
                  <input
                    id="nt-yr"
                    required
                    value={newTxn.academicYear}
                    onChange={(e) => setNewTxn((p) => ({ ...p, academicYear: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nt-lmr">Installment (Marathi)</label>
                  <input
                    id="nt-lmr"
                    required
                    value={newTxn.installmentLabelMr}
                    onChange={(e) => setNewTxn((p) => ({ ...p, installmentLabelMr: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nt-len">Installment (English)</label>
                  <input
                    id="nt-len"
                    required
                    value={newTxn.installmentLabelEn}
                    onChange={(e) => setNewTxn((p) => ({ ...p, installmentLabelEn: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nt-amt">Disbursed Amount (INR)</label>
                  <input
                    id="nt-amt"
                    type="number"
                    required
                    value={newTxn.disbursedInr}
                    onChange={(e) =>
                      setNewTxn((p) => ({ ...p, sanctionedInr: e.target.value, disbursedInr: e.target.value }))
                    }
                  />
                </div>
                <div className="field">
                  <label htmlFor="nt-date">Transaction Date</label>
                  <input
                    id="nt-date"
                    type="date"
                    required
                    value={newTxn.txnDate}
                    onChange={(e) => setNewTxn((p) => ({ ...p, txnDate: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nt-utr">UTR / Reference No.</label>
                  <input
                    id="nt-utr"
                    required
                    value={newTxn.utrNo}
                    onChange={(e) => setNewTxn((p) => ({ ...p, utrNo: e.target.value }))}
                  />
                </div>
              </div>
              <div className="btn-row" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="btn secondary"
                  onClick={() => addTxnDialogRef.current?.close()}
                >
                  {t('admin.cancel')}
                </button>
                <button type="submit" className="btn">
                  {t('admin.save')}
                </button>
              </div>
            </form>
          </dialog>
        </div>
      )}

      {tab === 'cms' && (
        <div>
          <div className="box">
            <h3 style={{ marginTop: 0 }}>Dynamic / Static Website Sections (Marathi & English)</h3>
            <div className="field" style={{ maxWidth: 320 }}>
              <label htmlFor="cms-section-select">Section</label>
              <select
                id="cms-section-select"
                value={cmsSectionKey}
                onChange={(e) => setCmsSectionKey(e.target.value)}
              >
                <option value="welcome">Home Welcome Card</option>
                <option value="hero">Hero Banner</option>
                <option value="topbar">Top Department Bar</option>
                <option value="footer">Footer Text</option>
              </select>
            </div>
            <form onSubmit={handleSaveSection}>
              <div className="grid2">
                <div className="field">
                  <label htmlFor="cms-tmr">Title (Marathi)</label>
                  <input
                    id="cms-tmr"
                    required
                    value={cmsForm.titleMr}
                    onChange={(e) => setCmsForm((p) => ({ ...p, titleMr: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="cms-ten">Title (English)</label>
                  <input
                    id="cms-ten"
                    required
                    value={cmsForm.titleEn}
                    onChange={(e) => setCmsForm((p) => ({ ...p, titleEn: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="cms-bmr">Body (Marathi)</label>
                  <textarea
                    id="cms-bmr"
                    rows={3}
                    required
                    value={cmsForm.bodyMr}
                    onChange={(e) => setCmsForm((p) => ({ ...p, bodyMr: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="cms-ben">Body (English)</label>
                  <textarea
                    id="cms-ben"
                    rows={3}
                    required
                    value={cmsForm.bodyEn}
                    onChange={(e) => setCmsForm((p) => ({ ...p, bodyEn: e.target.value }))}
                  />
                </div>
              </div>
              <div className="btn-row">
                <button type="submit" className="btn">
                  {t('admin.save')}
                </button>
                {cmsSavedMsg && <span className="tag ok">{cmsSavedMsg}</span>}
              </div>
            </form>
          </div>

          <div className="box">
            <h3 style={{ marginTop: 0 }}>Notices & Updates Manager</h3>
            <form onSubmit={handleCreateNotice}>
              <div className="grid2">
                <div className="field">
                  <label htmlFor="nn-tmr">Notice Title (Marathi)</label>
                  <input
                    id="nn-tmr"
                    required
                    value={newNotice.titleMr}
                    onChange={(e) => setNewNotice((p) => ({ ...p, titleMr: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nn-ten">Notice Title (English)</label>
                  <input
                    id="nn-ten"
                    required
                    value={newNotice.titleEn}
                    onChange={(e) => setNewNotice((p) => ({ ...p, titleEn: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nn-bmr">Notice Body (Marathi)</label>
                  <textarea
                    id="nn-bmr"
                    rows={2}
                    required
                    value={newNotice.bodyMr}
                    onChange={(e) => setNewNotice((p) => ({ ...p, bodyMr: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nn-ben">Notice Body (English)</label>
                  <textarea
                    id="nn-ben"
                    rows={2}
                    required
                    value={newNotice.bodyEn}
                    onChange={(e) => setNewNotice((p) => ({ ...p, bodyEn: e.target.value }))}
                  />
                </div>
              </div>
              <button type="submit" className="btn sm">
                + Add Notice
              </button>
            </form>

            {notices.map((n) => (
              <div key={n.id} className="grrow">
                <div>
                  <strong>{n.title_mr}</strong> / <span className="smallnote">{n.title_en}</span>
                </div>
                <button
                  type="button"
                  className="btn danger sm"
                  onClick={() => setConfirmDelete({ open: true, type: 'notice', id: n.id })}
                >
                  {t('admin.delete')}
                </button>
              </div>
            ))}
          </div>

          <div className="box">
            <h3 style={{ marginTop: 0 }}>FAQ Manager</h3>
            <form onSubmit={handleCreateFaq}>
              <div className="grid2">
                <div className="field">
                  <label htmlFor="nf-qmr">Question (Marathi)</label>
                  <input
                    id="nf-qmr"
                    required
                    value={newFaq.questionMr}
                    onChange={(e) => setNewFaq((p) => ({ ...p, questionMr: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nf-qen">Question (English)</label>
                  <input
                    id="nf-qen"
                    required
                    value={newFaq.questionEn}
                    onChange={(e) => setNewFaq((p) => ({ ...p, questionEn: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nf-amr">Answer (Marathi)</label>
                  <textarea
                    id="nf-amr"
                    rows={2}
                    required
                    value={newFaq.answerMr}
                    onChange={(e) => setNewFaq((p) => ({ ...p, answerMr: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="nf-aen">Answer (English)</label>
                  <textarea
                    id="nf-aen"
                    rows={2}
                    required
                    value={newFaq.answerEn}
                    onChange={(e) => setNewFaq((p) => ({ ...p, answerEn: e.target.value }))}
                  />
                </div>
              </div>
              <button type="submit" className="btn sm">
                + Add FAQ
              </button>
            </form>

            {faqs.map((f) => (
              <div key={f.id} className="grrow">
                <div>
                  <strong>{f.question_mr}</strong>
                </div>
                <button
                  type="button"
                  className="btn danger sm"
                  onClick={() => setConfirmDelete({ open: true, type: 'faq', id: f.id })}
                >
                  {t('admin.delete')}
                </button>
              </div>
            ))}
          </div>

          <div className="box">
            <h3 style={{ marginTop: 0 }}>Government Resolutions (GR) & PDF Uploads</h3>
            <form onSubmit={handleCreateGr}>
              <div className="grid2">
                <div className="field">
                  <label htmlFor="ng-tmr">GR Title (Marathi)</label>
                  <input
                    id="ng-tmr"
                    required
                    value={newGr.titleMr}
                    onChange={(e) => setNewGr((p) => ({ ...p, titleMr: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ng-ten">GR Title (English)</label>
                  <input
                    id="ng-ten"
                    required
                    value={newGr.titleEn}
                    onChange={(e) => setNewGr((p) => ({ ...p, titleEn: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ng-num">GR Number</label>
                  <input
                    id="ng-num"
                    value={newGr.grNumber}
                    onChange={(e) => setNewGr((p) => ({ ...p, grNumber: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ng-date">GR Date</label>
                  <input
                    id="ng-date"
                    type="date"
                    value={newGr.grDate}
                    onChange={(e) => setNewGr((p) => ({ ...p, grDate: e.target.value }))}
                  />
                </div>
                <div className="field">
                  <label htmlFor="ng-pdfurl">External PDF Link (Optional — recommended on free hosting)</label>
                  <input
                    id="ng-pdfurl"
                    type="url"
                    placeholder="https://..."
                    value={newGr.pdfUrl}
                    onChange={(e) => setNewGr((p) => ({ ...p, pdfUrl: e.target.value }))}
                  />
                </div>
              </div>
              <button type="submit" className="btn sm">
                + Add GR Entry
              </button>
            </form>

            {grs.map((g) => (
              <div key={g.id} className="grrow">
                <div>
                  <strong>{g.title_mr}</strong> ({g.gr_number || '—'})
                  {g.pdf_url && (
                    <div className="smallnote">
                      PDF: <a href={g.pdf_url}>{g.pdf_filename || g.pdf_url}</a>
                    </div>
                  )}
                </div>
                <div className="btn-row">
                  <label className="btn secondary sm" style={{ cursor: 'pointer' }}>
                    Upload PDF
                    <input
                      type="file"
                      accept="application/pdf"
                      className="visually-hidden"
                      onChange={(e) => handleGrPdfUpload(g.id, e.target.files?.[0])}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn danger sm"
                    onClick={() => setConfirmDelete({ open: true, type: 'gr', id: g.id })}
                  >
                    {t('admin.delete')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'audit' && (
        <div className="box">
          <div tabIndex={0} role="region" aria-label={t('admin.tabAudit')} className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <th scope="row">{new Date(log.created_at).toLocaleString()}</th>
                    <td data-label="Actor">{log.actor_mobile || '—'}</td>
                    <td data-label="Action">{log.action}</td>
                    <td data-label="Entity">
                      {log.entity} {log.entity_id ? `#${log.entity_id}` : ''}
                    </td>
                    <td data-label="Details">
                      <code>{JSON.stringify(log.details_json || {})}</code>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete?.open)}
        title={t('admin.delete')}
        message={t('admin.confirmDelete')}
        onConfirm={executeConfirmDelete}
        onCancel={() => setConfirmDelete(null)}
      />
    </section>
  );
}
