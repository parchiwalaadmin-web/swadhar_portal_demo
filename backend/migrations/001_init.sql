-- Swadhar Student Service Portal Schema (PostgreSQL 16+)
-- Optimized for 10,000+ students and 300,000+ bank transaction records.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE IF NOT EXISTS users (
  id BIGSERIAL PRIMARY KEY,
  mobile VARCHAR(15) NOT NULL UNIQUE,
  student_code VARCHAR(40) UNIQUE,
  email VARCHAR(160),
  password_hash TEXT NOT NULL,
  role VARCHAR(16) NOT NULL CHECK (role IN ('student', 'admin')),
  preferred_lang VARCHAR(4) NOT NULL DEFAULT 'mr' CHECK (preferred_lang IN ('mr', 'en')),
  must_change_password BOOLEAN NOT NULL DEFAULT TRUE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS student_profiles (
  user_id BIGINT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  full_name_mr VARCHAR(200) NOT NULL,
  full_name_en VARCHAR(200) NOT NULL,
  category VARCHAR(24) NOT NULL DEFAULT 'SC',
  dob DATE,
  gender VARCHAR(16),
  alt_phone VARCHAR(15),
  address_mr TEXT,
  address_en TEXT,
  college_name_mr VARCHAR(240),
  college_name_en VARCHAR(240),
  course_name VARCHAR(160),
  current_academic_year VARCHAR(16) NOT NULL DEFAULT '2025-26',
  application_status VARCHAR(24) NOT NULL DEFAULT 'pending'
    CHECK (application_status IN ('pending', 'under_review', 'approved', 'rejected', 'hold')),
  docs_status_json JSONB NOT NULL DEFAULT '{"caste": "pending", "income": "pending", "marksheet": "pending", "bonafide": "pending", "bank_passbook": "pending"}'::jsonb,
  bank_name VARCHAR(120),
  ifsc_code VARCHAR(16),
  account_masked VARCHAR(32),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Trigram indexes for fast admin search across 10,000+ students
CREATE INDEX IF NOT EXISTS idx_profiles_name_en_trgm ON student_profiles USING gin (full_name_en gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_profiles_name_mr_trgm ON student_profiles USING gin (full_name_mr gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_profiles_status ON student_profiles (application_status);
CREATE INDEX IF NOT EXISTS idx_users_role_active ON users (role, is_active);

CREATE TABLE IF NOT EXISTS bank_transactions (
  id BIGSERIAL PRIMARY KEY,
  student_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  academic_year VARCHAR(16) NOT NULL,
  installment_label_mr VARCHAR(120) NOT NULL,
  installment_label_en VARCHAR(120) NOT NULL,
  txn_type VARCHAR(16) NOT NULL DEFAULT 'credit' CHECK (txn_type IN ('credit', 'debit', 'adjustment')),
  sanctioned_paise BIGINT NOT NULL DEFAULT 0 CHECK (sanctioned_paise >= 0),
  disbursed_paise BIGINT NOT NULL DEFAULT 0 CHECK (disbursed_paise >= 0),
  txn_date DATE NOT NULL,
  utr_no VARCHAR(64) NOT NULL UNIQUE,
  bank_name VARCHAR(120),
  account_masked VARCHAR(32),
  status VARCHAR(20) NOT NULL DEFAULT 'credited' CHECK (status IN ('credited', 'pending', 'failed', 'reversed')),
  remarks_mr TEXT,
  remarks_en TEXT,
  created_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Composite index so 3-year ledger queries (~30 rows per student) remain <1ms at 300k-1M+ rows
CREATE INDEX IF NOT EXISTS idx_txn_student_year_date
  ON bank_transactions (student_id, academic_year, txn_date DESC);
CREATE INDEX IF NOT EXISTS idx_txn_year_status_date
  ON bank_transactions (academic_year, status, txn_date DESC);

-- Admin-managed dynamic & static portal sections (Hero, Topbar, Welcome, Footer, Eligibility Note)
CREATE TABLE IF NOT EXISTS portal_sections (
  section_key VARCHAR(64) PRIMARY KEY,
  title_mr TEXT NOT NULL,
  title_en TEXT NOT NULL,
  subtitle_mr TEXT,
  subtitle_en TEXT,
  body_mr TEXT NOT NULL,
  body_en TEXT NOT NULL,
  note_mr TEXT,
  note_en TEXT,
  updated_by BIGINT REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Admin-managed Notices & Updates
CREATE TABLE IF NOT EXISTS notices (
  id BIGSERIAL PRIMARY KEY,
  category_mr VARCHAR(80) NOT NULL,
  category_en VARCHAR(80) NOT NULL,
  title_mr VARCHAR(240) NOT NULL,
  title_en VARCHAR(240) NOT NULL,
  body_mr TEXT NOT NULL,
  body_en TEXT NOT NULL,
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notices_active_pinned ON notices (is_active, is_pinned, published_at DESC);

-- Admin-managed FAQs
CREATE TABLE IF NOT EXISTS faqs (
  id BIGSERIAL PRIMARY KEY,
  question_mr TEXT NOT NULL,
  question_en TEXT NOT NULL,
  answer_mr TEXT NOT NULL,
  answer_en TEXT NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Admin-managed Government Resolutions (GR) & PDFs
CREATE TABLE IF NOT EXISTS government_resolutions (
  id BIGSERIAL PRIMARY KEY,
  title_mr VARCHAR(260) NOT NULL,
  title_en VARCHAR(260) NOT NULL,
  gr_number VARCHAR(100),
  gr_date DATE,
  description_mr TEXT,
  description_en TEXT,
  tag_mr VARCHAR(60) NOT NULL DEFAULT 'लागू',
  tag_en VARCHAR(60) NOT NULL DEFAULT 'Active',
  pdf_filename VARCHAR(260),
  pdf_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Audit log for admin mutations & bulk imports
CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
  action VARCHAR(80) NOT NULL,
  entity VARCHAR(60) NOT NULL,
  entity_id VARCHAR(64),
  details_json JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_created_at ON audit_logs (created_at DESC);
