# AUS-NCC Portal

> **Digital Management System for the NCC Department, Assam University Silchar**

The AUS-NCC Portal digitises the manual operations of running the NCC unit — attendance registers, refreshment accounting, cadet selection, learning resources, and event management — into one organised, transparent, and tamper-evident system.

Built for **3 Assam Bn NCC (3AB - SD)** and **62 Assam Bn NCC (62AB - SW)** across Assam University Silchar.

---

## Table of Contents

- [System Overview](#system-overview)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Repository Structure](#repository-structure)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Database Schema](#database-schema)
- [Roles & Permissions](#roles--permissions)
- [Operational Services (Services 01–05)](#operational-services-services-0105)
- [Vendor Refreshment & Billing Station](#vendor-refreshment--billing-station)
- [Gateway & Candidate Selection Lifecycle](#gateway--candidate-selection-lifecycle)
- [API Reference](#api-reference)
- [Deployment](#deployment)
- [Handover Guide](#handover-guide)
- [Build Roadmap](#build-roadmap)
- [Assumptions](#assumptions)
- [Contributing](#contributing)

---

## System Overview

### Two Separate Systems

| | **AUS-NCC Portal** (this repo) | **NCC-VAC Portal** (external app) |
|---|---|---|
| Serves | NCC cadets + NCC admins | VAC students + VAC admins |
| Modules | Directory, Attendance, Selection, Camps & Events, Learning | Tests, continuous assessment, credit grading |
| Identity | Regimental No. (Unit-issued) / Admission No. | VAC Roll No. (University-issued) |
| Duration | 3-year course | 6 months / 1 semester |
| Production URL | Primary Institutional Deployment | [`https://vac-ncc-portal.vercel.app/`](https://vac-ncc-portal.vercel.app/) |

These are **separate applications** with separate backends and databases. A person can hold accounts in both systems — each authenticates independently.

### Dual Battalion Scoping — One Unified Codebase

| Unit Code | Full Name | Wing Context | Status |
|---|---|---|---|
| `3AB` | 3 Assam Bn NCC | Senior Division (SD) | Active (Primary) |
| `62AB` | 62 Assam Bn NCC | Senior Wing (SW) | Active (Integrated) |

Every collection carries an indexed `unit` field (`'3AB'` or `'62AB'`). Battalion context switching is seamless:
1. Admins and officers switch unit view via context switchers or active unit state.
2. New applicants pick their dedicated battalion through the **New Enrollment Gate** (`/selection/select-unit`).
3. Cadets belong to their assigned battalion ledger without cross-contamination.

---

## Architecture

**Modular Monolith** — one production-grade web application with clearly separated service modules.

```
┌────────────────────────────────────────────────────────────────────────┐
│                        FRONTEND (React 18 + Vite)                      │
│ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌────────────────┐  │
│ │ S01: Cadets  │ │S02:Attend-Bd │ │S03:Selection │ │S04:Camp & Event│  │
│ └──────┬───────┘ └──────┬───────┘ └──────┬───────┘ └───────┬────────┘  │
│        │                │                │                 │           │
│ ┌──────┴────────────────┴────────────────┴─────────────────┴─────────┐ │
│ │ S05: Learning & Training Management │ System Admin (RBAC/Accounts) │ │
│ └───────────────────────────────┬────────────────────────────────────┘ │
│                                 │ Shared (Auth, Navbar, Topbar, API)   │
└─────────────────────────────────┼──────────────────────────────────────┘
                                  │ REST (Axios with JWT Interceptor)
┌─────────────────────────────────┼──────────────────────────────────────┐
│                       BACKEND (Node.js + Express)                      │
│ ┌──────────────┐ ┌──────────────┐ ┌──────────────┐ ┌────────────────┐  │
│ │  attendance  │ │  selection   │ │    events    │ │    learning    │  │
│ └──────┬───────┘ └──────┬───────┘ └──────┬───────┘ └───────┬────────┘  │
│        │                │                │                 │           │
│ ┌──────┴────────────────┴────────────────┴─────────────────┴─────────┐ │
│ │         Shared Middleware (db, rbac, audit, cloudflare-storage)     │ │
│ └───────────────────────────────┬────────────────────────────────────┘ │
└─────────────────────────────────┼──────────────────────────────────────┘
                                  │
                   ┌──────────────┴──────────────┐
                   │ MongoDB Atlas │ Cloudflare  │
                   │ (Indexed)     │ R2 Storage  │
                   └───────────────┴─────────────┘
```

### Design Principles

- **Canonical Service Registry:** All navigation drawers, sub-navbars, and dashboard overview decks strictly share the identical 5 foundational service pillars.
- **Unit Scoping:** Every database query is strictly scoped by `unit` (`3AB` or `62AB`).
- **Audit Trail:** Every write action involving attendance marking, refreshment finances, candidate scoring, or role changes is recorded in `audit_logs`.
- **Serverless-Safe:** No persistent in-memory session dependencies; stateless JWT with MongoDB connection pooling.

---

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React 18 + Vite | Single Page Application with optimized modular routing |
| Routing | React Router DOM v6 | Protected client-side navigation with Role & Unit guards |
| HTTP Client | Axios | REST client with automated JWT bearer attachment |
| Styling | CSS3 + CSS Custom Properties | Custom institutional theme (Deep Navy `#1a237e`, Gold `#ffc107`, Sky Blue) |
| Backend | Node.js + Express | Modular REST API service handlers |
| Database | MongoDB Atlas (Mongoose) | Document store with unit-scoped indexes |
| Authentication | JWT + bcrypt + Email OTP | Stateless auth, 4-digit SHA-256 Email OTP verification, DOB password resets |
| Email Service | Nodemailer (Gmail SMTP) | OTPs, Selection & Welcome emails, opt-in BCC status/promotion/rank alerts, 3-milestone SUO alerts |
| Sarthi AI | Google Gemini + Sarvam AI | Question Bank MCQ drafting, test builder, event co-planner & on-demand cadet MCQ explanations |
| File Storage | Cloudflare R2 (`@aws-sdk/client-s3`) | Geo-tagged parade photos, bill receipts, 19-subject syllabus PDFs, gallery assets |
| Reporting | csv-writer, jsPDF, window.print | Server-side CSV exports and official Battalion military order sheets |

---

## Repository Structure

```
aus-ncc/
├── backend/
│   ├── api/
│   │   └── index.js                    # Serverless entry point (Vercel)
│   ├── modules/
│   │   ├── auth/                       # Auth endpoints, JWT issuance, profile
│   │   ├── users/                      # User management, Central Directory, promotions
│   │   ├── attendance/                 # Sessions, geo-checkins, refreshment ledger
│   │   ├── selection/                  # Candidate registration, 5-stage trials, rank board
│   │   ├── events/                     # Camp notices, merit nominations, AI event studio
│   │   ├── gallery/                    # Glimpses, camps, reviews, training videos & dress guide
│   │   └── learning/                   # Syllabi, question banks, mock exams, PYQ hub
│   ├── shared/
│   │   ├── db.js                       # Cached MongoDB connection
│   │   ├── rbac.js                     # RBAC middleware & service access enforcement
│   │   ├── audit.js                    # Audit logging helper
│   │   ├── storage.js                  # Cloudflare R2 bucket interface
│   │   ├── mailer.js                   # Nodemailer Gmail SMTP transactional templates
│   │   ├── otp.js                      # 4-digit crypto OTP generator & verifier
│   │   └── otpToken.model.js           # MongoDB TTL schema for hashed OTP tokens
│   ├── seeds/
│   │   ├── seed-units.js               # Units, default settings & bootstrap admin seeding
│   │   ├── seed-syllabus.js            # 19 DG NCC syllabus subjects (auto-called at runtime)
│   │   └── seedCadets.js               # Clean 12-cadet no-slash pilot seed (run once)
│   ├── app.js                          # Express application entry
│   ├── vercel.json                     # Vercel serverless route config
│   └── package.json
├── frontend/
│   ├── public/
│   │   ├── logos/                      # University & NCC crest logos
│   │   └── glimpses/                   # Institutional training & hero photography
│   ├── src/
│   │   ├── components/                 # Shared UI components
│   │   │   ├── Navbar/                 # Dual-tier Navbar & InstitutionalTopbar
│   │   │   ├── Footer/                 # Institutional Footer
│   │   │   └── Layout/                 # Application shell
│   │   ├── pages/                      # Domain pages
│   │   │   ├── LandingPage/            # Hero section with middle face clearance & portal links
│   │   │   ├── CandidateSelectUnitPage/# Unit picker for applicants (3 AB vs 62 AB)
│   │   │   ├── LoginPage/              # Unified sign-in
│   │   │   └── DashboardPage/          # Administrative & Cadet dashboard home
│   │   ├── modules/
│   │   │   ├── attendance/             # Service 02: Attendance Board
│   │   │   ├── cadet/                  # Cadet Portal (Home, Classroom, Field Guide, Mobile Nav)
│   │   │   ├── selection/              # Service 03: Cadet Intake & Selection
│   │   │   ├── events/                 # Service 04: Camp & Event
│   │   │   ├── gallery/                # Gallery CMS & Dress Guide uploader
│   │   │   ├── learning/               # Service 05: Learning & Training Management
│   │   │   └── vendor/                 # Vendor Refreshment & Billing Station
│   │   ├── shared/                     # Auth context, route guards, API client
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── vercel.json                     # SPA rewrite config
│   └── package.json
└── README.md
```

---

## Getting Started

### 1. Clone and Install

```bash
git clone <repo-url> aus-ncc
cd aus-ncc

# Install Backend dependencies
cd backend
npm install

# Install Frontend dependencies
cd ../frontend
npm install
```

### 2. Configure Environment

Copy `.env.example` templates and set appropriate keys:

```bash
# Backend
cp backend/.env.example backend/.env

# Frontend
cp frontend/.env.example frontend/.env
```

### 3. Seed Database

```bash
cd backend
npm run seed                # Seeds 3AB/62AB units, default settings & bootstrap admin accounts
# Optional (run once BEFORE real cadets register — clears existing cadets):
node seeds/seedCadets.js    # Seeds 12 clean unclaimed pilot cadets (no-slash format)
```

> `seeds/seed-syllabus.js` is invoked automatically at runtime by the Learning service when the `syllabus_subjects` collection is empty. Keep it in place.

### 4. Run Development Servers

```bash
# Backend (Port 5000)
cd backend
npm run dev

# Frontend (Port 5173)
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## Environment Variables

### Backend (`backend/.env`)

| Variable | Description |
|---|---|
| `MONGODB_URI` | MongoDB Atlas connection string |
| `JWT_SECRET` | Secret key for signing JWTs |
| `JWT_EXPIRES_IN` | Token validity duration (e.g. `7d`) |
| `R2_ACCOUNT_ID` | Cloudflare account ID |
| `R2_ACCESS_KEY_ID` | Cloudflare R2 access key |
| `R2_SECRET_ACCESS_KEY` | Cloudflare R2 secret key |
| `R2_BUCKET_NAME` | Cloudflare R2 bucket name |
| `R2_PUBLIC_URL` | Public base URL for R2 bucket |
| `EMAIL_USER` | Gmail address for Nodemailer SMTP authentication & `From` header |
| `EMAIL_PASS` | 16-character Gmail App Password for SMTP |
| `EMAIL_ADMIN_COMMON` | Optional common admin notification email |
| `GEMINI_API_KEY` | Optional Google Gemini API key (Sarthi AI features) |
| `SARVAM_API_KEY` | Optional Sarvam AI API key |
| `FRONTEND_URL` | Frontend portal base URL for email links (e.g. `http://localhost:5173` or live Vercel URL) |
| `PORT` | Local dev port (`5000`) |

### Frontend (`frontend/.env`)

| Variable | Description | Default |
|---|---|---|
| `VITE_API_URL` | Base API URL (**must end in `/api`** in production, e.g. `https://<backend>.vercel.app/api`) | `/api` |
| `VITE_VAC_PORTAL_URL` | Live NCC-VAC Portal Link | `https://vac-ncc-portal.vercel.app/` |
| `VITE_APP_NAME` | Portal Title | `AUS-NCC Portal` |

---

## Roles & Permissions

| Role | Scope | Purpose |
|---|---|---|
| `lead_admin` | Global (All Units & Modules) | Technical custodian, officer RBAC & handover approvals |
| `cto` | Battalion-Scoped (`3AB` or `62AB`) | Care Taker Officer commanding the unit |
| `suo` | Battalion-Scoped (`3AB` or `62AB`) | Senior Under Officer (annual handover enabled by Lead Admin) |
| `assistant` | Battalion-Scoped | Assigned administrative helpers |
| `ncc-cdt` | Self / Cadet-Scoped | Registered Senior Division / Senior Wing cadets |

> Officer accounts support Lead-Admin-managed **service access permissions**, **approved unit handover** (activates incoming officer & suspends outgoing officer on first login), and **4-digit Email OTP password reset** (`/forgot-password/admin`).

---

## Operational Services (Services 01–05)

### Service 01: Cadet Directory Hub (`/dashboard/cadets`)
- **3-Slot Batch Intake:** Dedicated CSV ingestion slots for 1st, 2nd, and 3rd year cohorts with automated DOB initialization.
- **1 April Promotion Engine:** Controlled annual promotion workflow (`1st Year → 2nd Year → 3rd Year → Alumni`) with dry-run verification.
- **Master Directory:** Unified nominal roll with real-time filters (batch, wing, rank, status) and inline profile editor.

### Service 02: Attendance Board (`/dashboard/attendance`)
- **Geofenced Parades:** Real-time Haversine perimeter verification on Assam University drill grounds with countdown timer and grace window.
- **Evidence Archival:** Mandatory geo-tagged photo upload stored in Cloudflare R2 with latitude/longitude stamps.
- **Refreshment Allowance Ledger:** Automated calculation at official statutory rate (₹18/parade/cadet), vendor bill archives, payment logs, and Directorate NER sync.
- **Vigilance Watchdog:** Anti-favoritism audit logs tracking session extensions, manual proxy overrides, and headcount mismatches.

### Service 03: Cadet Intake & Selection (`/dashboard/selection`)
- **Pipeline 1 — 1st-Year Enrollment Intake:**
  - Automated military chest number allocation (`SD-001`, `SW-001`).
  - Cutoff-free single-day trials across Physical Endurance (1.6 km run, pushups, situps), Written Assessment, and Officer Interview.
  - Dynamic vacancy monitoring (35 SD, 15 SW) with automated composite merit score ranking.
  - Stage 5 Graduation: Auto-enrollment into Central Cadet Directory upon DG NCC regimental number entry.
- **Pipeline 2 — 2nd-Year Rank Selection Board:**
  - Direct candidate pool synchronization from active 2nd-year directory.
  - Automated drill attendance sync from closed parade muster rolls.
  - Physical drill bearing evaluations, viva voce scoring, and strict quota enforcement (SD: 1 CPL + 2 LCPL; SW: 1 CPL + 2 LCPL).
  - One-click Battalion Promulgation Order Sheet (Form AUS-NCC/RANK-PROM/2026).

### Service 04: Camp & Event (`/dashboard/events` & `/dashboard/camps`)
- **Camp Management:**
  - Annual Training Camp (ATC / CATC) notices and vacancy broadcasts.
  - Merit-based nomination scoring factoring attendance percentage and special skills.
  - Past camp service logging and statutory B/C Certificate exam eligibility ledger.
  - Clean Demography Card with `+ Publish Notice` action.
- **Event Management:**
  - Institutional ceremonies, morning muster roll, and platoon squad rosters.
  - AI Strategy Studio for structured institutional event planning.
  - Clean Demography Card with direct `[ AI Studio ]` and `[ Manage Squad Roster ]` triggers.

### Service 05: Learning & Training Management (`/dashboard/learning`)
- **Executive 50 : 50 Layout:**
  - **Left Card (50%):** Institutional Demography Card summarizing DG NCC Common & Specialised training subjects across 3 AB SD & 62 AB SW.
  - **Right Card (50%):** 2×2 Summary Deck with live metrics (Total Resources, Questions, Active Tests, PYQs).
- **Academic Capabilities:**
  - Master syllabus slots for 1st Year Induction, B-Certificate, and C-Certificate.
  - Bulk MCQ ingestion (CSV/JSON) and AI Question Generator linked to uploaded study material.
  - Mock Practice Tests vs Timed Assessment Exams with anti-cheat surveillance.
  - Historical Past Year Question Paper (PYQ) repository.

---

## Vendor Refreshment & Billing Station

A dedicated portal for authorized university canteen vendors (e.g. *Annapurna Hotel & Refreshments* for 3AB and *Maa Kali Canteen & Bakery* for 62AB) accessible directly through the **Vendor Door** at `/entry-gate`:

1. **Authentication & Identity Recovery:**
   - **Vendor Door Login (`/vendor/login`):** Single-word identifier (`Identifier` / `Password`) with contextual battalion scoping (`3AB` vs `62AB`).
   - **Aadhaar-Verified Password Reset (`/vendor/forgot-password`):** Secure credential recovery verified against the canteen proprietor's registered 12-digit Aadhaar number.
   - **Back Door Navigation:** Accessible `← Return to Entry Gate` navigation row on all authentication cards.
   - **Clean Architecture:** Distraction-free authentication cards without redundant footers or intrusive badges.

2. **Vendor Onboarding Lifecycle (`/vendor/onboarding`):**
   - Single-word configuration fields: **`Canteen`**, **`Registration`**, **`Address`**, **`Aadhaar`** (number + compressed document scan), **`Account`**, **`IFSC`**, and **`Bank`**.
   - Action: **`[ Enter Vendor Room → ]`**.

3. **Two-Tier Vendor Dashboard (`/vendor/dashboard`):**
   - **Header:** Institutional Topbar with official **Vendor Profile Menu** (avatar, canteen affiliation, and clean sign-out).
   - **Section 1 (Strict 50:50 Top Layout):**
     - **Left Card:** Vendor Demography Card (Canteen Name, Reg No., Proprietor, Mobile, Battalion, Campus Address).
     - **Right Card:** Disbursement Ledger with matching institutional badge styling, minimum-brightness green Recent Credit strip, and **`[ + Record Payment ]`** modal with separate **`Date`** and **`Time`** inputs (no file upload required).
   - **Section 2 (Split Sub-Tables):**
     - **Refreshment Record:** Sourced directly from Admin Vendor Management (`S No.` | `Date` | `Time` | `Bill Amount` | `Bill-Proof` preview modal | `Status`).
     - **Billing Ledger:** Sourced live from vendor payment submissions (`S No.` | `Date` | `Time` | `Credit Amount` | `Reference / UTR`).
   - **Bottom Spacing:** Generous spacing before the institutional footer for an uncluttered visual presentation.

---

## Gateway & Candidate Selection Lifecycle

```
[ Landing Page ]
       │
       ├──► [ VAC NCC Portal ] ───────────► (https://vac-ncc-portal.vercel.app/)
       │
       ├──► [ Entry Gate ] ──────────────► /entry-gate (Existing Cadets & Officers)
       │
       └──► [ ★ New Enrollment Gate ] ────► /selection/select-unit
                                                    │
                                   ┌────────────────┴────────────────┐
                                   ▼                                 ▼
                          [ Apply for 3 AB ]                [ Apply for 62 AB ]
                           (Senior Division)                 (Senior Wing)
                                   │                                 │
                                   └────────────────┬────────────────┘
                                                    ▼
                                   [ Candidate Registration ]
                                   (4-Digit Email OTP + Cross-Unit Lock)
                                                    │
                                                    ▼
                                   [ Candidate Onboarding ]
                                   (Chest No + Selection Process Email)
                                                    │
                                                    ▼
                                   [ Single-Day Induction Trials ]
                                   (Physical + Written + Interview)
                                                    │
                                                    ▼
                                   [ Central Directory Commissioning ]
```

1. **Standardized Institutional Topbar:** Clean institutional header anchored by the official NCC crest and dynamic battalion label (`3 & 62 Assam Bn NCC`).
2. **4-Digit Email OTP Verification & Cross-Unit Lock:** Both 1st-year candidates (`/selection/register`) and active/enrolled cadets (`/login/cadet`) verify their email via a SHA-256 hashed 4-digit OTP (5-minute expiry, max 4 attempts, 60s resend cooldown) before onboarding. Candidate `admissionNo` and `email` are checked across both units in the active cycle to prevent cross-unit duplicate registration.
3. **Post-Onboarding Welcome & Selection Emails:** Completing onboarding triggers non-blocking transactional emails — Chest Number & 5-Stage Selection Process guide for 1st-year candidates, and Official Welcome Note & Login Details for active cadets.
4. **Candidate Auth & Recovery:** Dedicated candidate login and manual password reset verified securely through **Admission No OR Chest No + Date of Birth**.

---

## API Reference

Base URL: `/api`

| Module | Method | Endpoint | Description | Access |
|---|---|---|---|---|
| **Auth** | `POST` | `/api/auth/login` | User login (Regimental / Admission No) | Public |
| | `POST` | `/api/auth/change-password` | Update account password | Authenticated |
| | `GET` | `/api/auth/me` | Fetch active user identity | Authenticated |
| **Selection** | `POST` | `/api/selection/register` | Register new intake candidate | Public |
| | `POST` | `/api/selection/login` | Candidate login with Chest / Admission No | Public |
| | `POST` | `/api/selection/forgot-password`| Reset candidate password via DOB verification | Public |
| | `GET` | `/api/selection/candidates` | List selection candidates (unit-scoped) | Admin |
| | `PATCH` | `/api/selection/candidates/:id/score`| Update trial scores | Admin |
| | `POST` | `/api/selection/graduated` | Commission candidate to Central Directory | Admin / Self |
| | `POST` | `/api/selection/applicants/notify-status` | Send opt-in BCC result emails (Selected / Waitlist / Not Selected) | Lead / CTO |
| | `GET` | `/api/selection/third-year-ranks` | List active 3rd-year cadets for direct rank allotment | Admin |
| | `POST` | `/api/selection/third-year-ranks/promulgate` | Update changed 3rd-year ranks & optional email alert | Lead / CTO |
| **Users** | `GET` | `/api/users` | List enrolled cadets (unit-scoped) | Admin |
| | `POST` | `/api/users/import-csv` | 3-slot batch CSV import | Admin |
| | `POST` | `/api/users/promote-all` | Annual April 1 promotion engine | Lead Admin / CTO |
| **Attendance**| `POST` | `/api/attendance/sessions` | Open geofenced training session | CTO / SUO |
| | `POST` | `/api/attendance/sessions/:id/mark`| Cadet GPS check-in | Cadet |
| | `PATCH` | `/api/attendance/sessions/:id/close`| Conclude session & verify roll | CTO / SUO |
| | `GET` | `/api/attendance/reports/unit` | Unit drill attendance ledger | Admin |
| **Refreshment**| `POST` | `/api/refreshment/bills` | Upload vendor refreshment receipt | CTO / SUO |
| | `GET` | `/api/refreshment/summary` | ₹18/cadet running balance summary | Admin |
| **Camps** | `GET` | `/api/events/camps` | List published camp notices | Authenticated |
| | `POST` | `/api/events/camps` | Publish new camp circular | Admin |
| | `POST` | `/api/events/camps/:id/interest`| Cadet express nomination interest | Cadet |
| **Events** | `GET` | `/api/events` | List institutional campus events | Authenticated |
| | `POST` | `/api/events/plan-ai` | AI Studio institutional event generator | Admin |
| **Learning** | `GET` | `/api/learning/overview` | Academic metrics overview | Authenticated |
| | `GET` | `/api/learning/resources`| List official study materials & syllabi | Authenticated |
| | `POST` | `/api/learning/questions/ai-generate`| AI question generator from study PDF | Admin |
| | `GET` | `/api/learning/tests` | List mock and assessment tests | Authenticated |
| | `GET` | `/api/learning/cadet/tests` | Year-matched Assessment (unit) & Mock (24×7) tests | Cadet |
| | `GET` | `/api/learning/my-submissions` | Logged-in cadet's completed attempts & review data | Cadet |
| | `POST` | `/api/learning/explain-question` | On-demand Sarthi AI explanation for wrong MCQs | Authenticated |

---

## Deployment

### MongoDB Atlas + Vercel (Frontend & Backend)

1. **MongoDB Atlas:** Create an M0+ cluster, add a DB user, and allow Network Access `0.0.0.0/0` (required for Vercel serverless IPs). `backend/shared/db.js` automatically connects to `dbName: 'aus-ncc'` with serverless connection caching.
2. **One-Time Atlas Bootstrap:** Run `npm run seed` inside `backend/` against your Atlas `MONGODB_URI` (and optionally `node seeds/seedCadets.js` **once before** real cadets register). Change default bootstrap admin passwords immediately after first login.
3. **Vercel Backend Project:** Set Root Directory to `backend` (`vercel.json` routes to `api/index.js`). Configure all backend env vars above and confirm `/api/health` returns `{ "success": true }`.
4. **Vercel Frontend Project:** Set Root Directory to `frontend` (`vercel.json` handles SPA rewrites). Set `VITE_API_URL=https://<your-backend>.vercel.app/api` (must end in `/api`) and `VITE_VAC_PORTAL_URL`.
5. **Post-Deploy Hookup:** Update `FRONTEND_URL` on Vercel Backend to your live frontend URL (+ redeploy), and add the live frontend origin to **Cloudflare R2 CORS** (`GET`, `PUT`, `HEAD`, allowed header `*`) so browser presigned uploads work in production.

---

## Build Roadmap

| Phase | Scope | Status |
|---|---|---|
| **Phase 0** | Core Foundation — auth, RBAC, shell, institutional theme, Cloudflare R2 | ✅ Completed |
| **Phase 1** | Service 01: Cadet Directory Hub & Service 02: Attendance Board | ✅ Completed & Verified |
| **Phase 2** | Service 03: Cadet Intake & Selection Console (1st-Yr Trials & 2nd-Yr Rank Board) | ✅ Completed & Verified |
| **Phase 3** | Service 04: Camp & Event (Camp Notices, Merit Engine, AI Studio, Squads) | ✅ Completed & Verified |
| **Phase 4** | Service 05: Learning & Training Management (Syllabus, Question Bank, Tests, PYQ) | ✅ Completed & Verified |
| **Phase 5** | Production Hardening — Vendor Station, Officer Role Management & Handover, Gallery CMS, Dress Guide | ✅ Completed & Verified |
| **Phase 6** | Cadet Dashboard & Mobile Navigation — Home sticky notes, Classroom, Tests, Dress Guide, WhatsApp-style bottom nav & Landing mobile menu | ✅ Pilot Ready |
| **Post-Pilot** | Remaining Field Guide tabs (`PT`, `Drill`, `Sports`, `Weapons`) & real-device mobile polish | ⏳ Planned |
| **Handover** | Dockerization, Assam University on-prem/cloud migration, admin transfer | ⏳ Planned |

---

## Timezone

All operations, attendance timestamps, audit trails, and schedules strictly use **Asia/Kolkata (IST)** — `UTC+05:30`.

---

## License

Private and Confidential — NCC Department, Assam University Silchar. All rights reserved.
