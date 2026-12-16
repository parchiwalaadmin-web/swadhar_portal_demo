# स्वाधार विद्यार्थी सेवा पोर्टल (Swadhar Student Service Portal)

Bilingual (**Marathi + English**) student service portal and admin CMS designed for **10,000+ students** and **300,000+ bank transaction records** (10 transactions/year × 3 years) at minimum paid hosting cost (~$6/month single VPS).

## Architecture

- **Frontend (`frontend/`):** React 19 + TypeScript + Vite + `react-i18next` (`mr` / `en`) + `Noto Sans Devanagari`
- **Backend (`backend/`):** Node.js + Express + TypeScript + `pg` + `exceljs` + `zod` + JWT HTTP-only cookies
- **Database:** PostgreSQL 16 with `pg_trgm` trigram search and composite `(student_id, academic_year, txn_date DESC)` index
- **Production Proxy:** Caddy (serves React static files, proxies `/api` & `/uploads`, automatic HTTPS)

## Key Features

- **Public Bilingual Portal:** Home, Notices & Updates, Eligibility Checker, Searchable FAQ (`<details>` accordion), Government Resolutions (with PDF downloads).
- **Student Portal (`/student`):** Registered Mobile Number / Student Code + Password login, application & document verification status, **past 3 years bank transaction ledger** with year/status filters, CSV export, printable statement, editable contact profile, and password change.
- **Admin Panel (`/admin`):**
  - Paginated 10,000+ student directory & 300,000+ transaction ledger
  - **Excel/CSV Bulk Import** (with downloadable `.xlsx` templates) for onboarding students and importing bank transactions (automatic `utr_no` deduplication)
  - **Dynamic/Static Website CMS (MR + EN):** Edit Welcome/Hero/Footer text, Notices, FAQs, and upload GR PDFs without redeploying
  - Audit logs for all admin actions

## Local Development

1. Start PostgreSQL 16 (locally or via Docker) and copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies and seed core data:
   ```bash
   cd backend && npm install && npm run seed
   # Optional: generate 10,000 students + 300,000 transactions for scale testing:
   # npm run seed -- --scale
   npm run dev
   ```
3. Start the React frontend in another terminal:
   ```bash
   cd frontend && npm install && npm run dev
   ```
4. Open `http://localhost:5173`:
   - **Demo Student:** `9876543210` / `Student@123`
   - **Demo Admin:** `9999999999` / `Admin@1234` (change immediately in production!)

## Production Deployment (~$6/month VPS)

1. Provision a 2 GB RAM Ubuntu VPS (Hetzner / DigitalOcean / Vultr) with Docker & Docker Compose.
2. Copy the repo, create `.env` from `.env.example` with strong `POSTGRES_PASSWORD`, `JWT_SECRET`, `SITE_DOMAIN=portal.yourdomain.in`, `CORS_ORIGIN=https://portal.yourdomain.in`, and `COOKIE_SECURE=true`.
3. Launch and seed:
   ```bash
   docker compose up -d --build
   docker compose exec api node dist/seed.js
   ```
4. Make `scripts/backup-db.sh` executable (`chmod +x scripts/backup-db.sh`) and schedule daily backups via `crontab -e`.
# swadhar_portal_demo
