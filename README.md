# Offline Field Issue Tracker

**NilePixel Technologies – Cohort 1 Graduation Project**

An offline-first, full-stack infrastructure issue reporting, triage, and synchronization platform built inside a single unified monorepo. Field workers can capture and manage infrastructure issues (broken water points, equipment damage, service interruptions, safety hazards, maintenance needs) even with zero internet connectivity, while coordinators and administrators manage workflows, users, and system health.

---

## 1. Problem Statement
Field technicians inspecting rural or remote public infrastructure frequently operate in areas with unreliable cellular coverage or complete network dead zones. Traditional online-only web applications fail in these environments—causing lost inspection data, duplicate submissions upon retry, or blocked field operations.

## 2. Project Objectives
- Enable uninterrupted field issue reporting both **online and offline** within a single Progressive Web App (PWA).
- Persist local reports and synchronization queues durably in **IndexedDB (Dexie.js)** across refreshes and restarts.
- Automatically synchronize queued reports to **PostgreSQL** when backend connectivity is verified, preventing duplicates via UUID idempotency and protecting coordinator-managed statuses via optimistic concurrency control.
- Enforce strict backend **Role-Based Access Control (RBAC)** across three distinct roles: **Field Worker**, **Coordinator**, and **Administrator**.

## 3. Main Features
- **Premium SaaS Landing Experience (`FieldTrack`)**: Linear/Stripe-inspired landing page with animated hero dashboard preview, 8 feature cards, 4-step workflow, interactive offline-to-online sync demonstration, role benefits, FAQ accordion, and responsive mobile menu.
- **Offline-First Reporting & PWA**: Service Worker app-shell caching, Web App Manifest, IndexedDB persistence (`reports`, `syncQueue`, `activities`, `cachedUsers`, `syncMetadata`), compressed offline photo attachments, and real-time connectivity probing (`Online`, `Offline`, `Connecting`, `Server unavailable`).
- **3-Tier Approval Hierarchy (`Administrator → Coordinators → Field Workers`)**: Public registration for Coordinators & Field Workers in `PENDING_APPROVAL` status, team-scoped Coordinator approvals & report triage, and Admin oversight with worker assignment/transfer and suspension controls.
- **Password Recovery & Security**: Forgot-password / reset-password via Nodemailer SMTP and single-use SHA-256 tokens, initial Administrator mandatory password change, show/hide password, and Remember-Me HTTP-only JWT sessions.
- **Automatic Synchronization Engine**: Mutex-locked sync runner, exponential backoff retries, permanent vs. retryable error classification, interrupted-sync crash recovery, and server-authoritative conflict resolution.
- **Three Role-Specific Dashboards**:
  - **Field Worker**: Overview KPIs, priority chart, My Reports, Create Report, Drafts, Synchronization Monitor, Activity History, Profile, Settings.
  - **Coordinator**: Operations Overview, category/priority charts, All Reports, Pending Review, Assigned, In Progress, Resolved, Rejected, Activity History, Profile.
  - **Administrator**: System Overview, User Management (create/edit/activate/deactivate/role changes with safeguards), Field Workers, Coordinators, All Reports, Activity Audit Log, Sync Monitoring, System Health, Settings.
- **Enterprise UI/UX**: Light & Dark mode, responsive desktop/tablet/mobile layout, search, multi-facet filtering, sorting, and pagination.

## 4. Technology Stack
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router v7, Axios, Lucide React, Dexie.js (IndexedDB), React Hook Form, Zod, Recharts, Service Worker / PWA.
- **Backend**: Node.js, Express 4, TypeScript, PostgreSQL (Neon Serverless / `pg`), Drizzle ORM, JWT (HTTP-only cookies), `bcryptjs`, Zod, Helmet, CORS.
- **Testing**: Vitest, React Testing Library, Supertest, `fake-indexeddb`, `@electric-sql/pglite` PostgreSQL test harness.

## 5. System Architecture
Detailed architecture diagrams and design rationale are documented in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 6. Folder Structure
All frontend and backend modules live together inside one root directory organized by functionality (no separate `frontend/` or `backend/` folders):

```text
offline-field-issue-tracker/
├── api/                      # Vercel serverless Express entrypoint (index.ts)
├── drizzle/                  # Drizzle Kit SQL migrations
├── public/                   # manifest.json, service-worker.js, icons/
├── src/
│   ├── components/           # React UI components (common, dashboard, layout, reports, synchronization, ui)
│   ├── pages/                # React pages (auth, common, worker, coordinator, admin)
│   ├── layouts/              # DashboardLayout
│   ├── hooks/                # Custom React hooks (useDebounce)
│   ├── context/              # AuthContext, SyncContext, ThemeContext
│   ├── database/             # Dexie IndexedDB schema & offline reportStore
│   ├── sync/                 # Connectivity probe & automatic syncEngine
│   ├── validation/           # Client Zod form schemas
│   ├── config/               # Environment & pooled PostgreSQL connection + transaction helper
│   ├── constants/            # Shared roles, categories, priorities, workflow transitions
│   ├── db/                   # Drizzle PostgreSQL schema & DTO serializers
│   ├── repositories/         # PostgreSQL data access layer
│   ├── services/             # Application services (api.ts + auth/user/report/sync/activity/notification/dashboard)
│   ├── controllers/          # Express API controllers
│   ├── routes/               # Express API routes + ProtectedRoute.tsx
│   ├── middleware/           # JWT auth, RBAC, Zod validation, centralized error handler
│   ├── validators/           # Express Zod request validators
│   ├── seeders/              # Environment-configured development seeder
│   ├── types/                # Shared TypeScript interfaces & Express declarations
│   ├── utils/                # Formatting, sanitization, errors, response helpers
│   ├── app.ts                # Express app (API routes + production Vite static serving)
│   ├── server.ts             # Express server entrypoint
│   ├── App.tsx               # React router & providers
│   └── main.tsx              # React entrypoint & Service Worker registration
├── tests/                    # Unified Vitest suite (API, security, UI, IndexedDB sync)
├── scripts/                  # seed.ts & waitForBackend.ts
├── docs/                     # Technical documentation
├── drizzle.config.ts
├── vercel.json
├── index.html
├── package.json              # Single root package.json
├── tsconfig.json
├── tsconfig.server.json
├── vite.config.ts
├── vitest.config.ts
├── .env.example
├── .gitignore
└── README.md
```

## 7. Database Design
PostgreSQL tables (`users`, `account_status_history`, `reports`, `report_status_history`, `assignments`, `activities`, `sync_logs`, `notifications`, `password_reset_tokens`) and Dexie IndexedDB tables (`reports`, `syncQueue`, `activities`, `cachedUsers`, `syncMetadata`) are documented in [docs/DATABASE-DESIGN.md](docs/DATABASE-DESIGN.md).

## 8. User Roles & Permissions
| Capability | Field Worker | Coordinator | Administrator |
| :--- | :---: | :---: | :---: |
| Public Self-Registration | Yes | No | No |
| Create / Edit Own Drafts & Submit Reports (Online & Offline) | Yes | Yes | Yes |
| View Own Reports & Sync Status | Yes | Yes | Yes |
| Correct & Resubmit Own Rejected Reports | Yes | No | No |
| View All Submitted Reports (Excl. Private Drafts) | No | Yes | Yes |
| Assign, Move to In Progress, Reject, Resolve, Reopen Reports | No | Yes | Yes |
| Create / Edit / Activate / Deactivate Users & Change Roles | No | No | Yes |
| View System Health & Global Sync Monitoring | No | No | Yes |

## 9. Installation & Setup

### Prerequisites
- Node.js >= 18 and npm >= 9
- A PostgreSQL database (managed **Neon PostgreSQL** or local PostgreSQL v15+)

### Installation
```bash
git clone <repository-url>
cd offline-field-issue-tracker
npm install
cp .env.example .env
```

### PostgreSQL & Drizzle Migrations
Update `.env` with your PostgreSQL connection string:
- Neon PostgreSQL: `DATABASE_URL=postgresql://<user>:<password>@<endpoint>-pooler.<region>.aws.neon.tech/<db>?sslmode=require`
- Local PostgreSQL: `DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:5432/offline_field_issue_tracker`

Apply the Drizzle schema migrations:
```bash
npm run db:migrate
```

### Environment Variables
See [.env.example](.env.example) for all variables:
- **Core & Database**: `PORT`, `APP_BASE_URL`, `DATABASE_URL`, `DATABASE_TEST_URL`, `CORS_ORIGIN`
- **Security**: `JWT_SECRET`, `JWT_EXPIRES_IN`, `COOKIE_NAME`, `COOKIE_SECURE`, `OFFLINE_SESSION_TTL_HOURS`, `RESET_TOKEN_TTL_MINUTES`
- **Initial Administrator Bootstrap**: `ADMIN_EMAIL`, `ADMIN_INITIAL_PASSWORD`, `ADMIN_NAME` (e.g. `admin@example.com` in docs; hashed with bcrypt on first startup, and required to change password after first login)
- **Email Provider (Forgot/Reset Password)**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`
- **Development Seed**: `ALLOW_SEED`, `SEED_COORDINATOR_*`, `SEED_WORKER1_*`, `SEED_WORKER2_*`

## 10. Seeding & Initial Administrator Bootstrap
1. Set `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` in `.env` (for example, `admin@example.com` in documentation; use a strong non-default password in real environments). On server startup, `bootstrapInitialAdmin()` safely creates the single initial Administrator **only if no Administrator exists**, flagging `mustChangePassword: true` so the Admin must update the password after first login.
2. For development sample data (approved & pending Coordinators, approved & pending Workers, and sample reports), ensure `NODE_ENV=development` and `ALLOW_SEED=true` in `.env`, then run:
   ```bash
   npm run seed
   ```

## 11. Running Development & Production Builds
```bash
# Start both Express backend (port 5000) and Vite frontend (port 5173) together
npm run dev

# Typecheck & build production server + frontend bundle into dist/
npm run lint
npm run build

# Start production Express server (serves both /api/* and built frontend dist/public/)
npm start
```

## 12. Running Automated Tests
```bash
npm run test
```
See [docs/TESTING.md](docs/TESTING.md) for full test coverage details.

## 13. Offline Functionality & Synchronization Strategy
- Offline reports receive a client UUID (`localId`) and are stored immediately in IndexedDB (`db.reports` and `db.syncQueue`).
- The connectivity service probes `GET /api/health` in addition to listening to browser `online`/`offline` events.
- When connectivity returns, `syncEngine.ts` recovers any interrupted `SYNCING` records, uploads batches idempotently to `POST /api/sync/reports`, handles conflicts via `version` and server-authoritative statuses, and pulls updated statuses.
- See [docs/SYNC-STRATEGY.md](docs/SYNC-STRATEGY.md) and [docs/API.md](docs/API.md).

## 14. Security Approach
HTTP-only JWT cookies, `bcryptjs` password hashing, backend RBAC middleware, parameterized Drizzle SQL queries, input sanitization, Zod schema validation, last-active-admin safeguards, and bounded offline session caching are detailed in [docs/SECURITY.md](docs/SECURITY.md).

## 15. Assumptions, Design Decisions & Known Limitations
- Full list of architectural assumptions: [docs/ASSUMPTIONS.md](docs/ASSUMPTIONS.md).
- **Known Limitations**:
  - Offline sessions rely on a bounded cached profile (`OFFLINE_SESSION_TTL_HOURS`) and cannot perform fresh logins or privileged user-management operations while disconnected.
  - Binary photo/media attachments are not included in v1 to preserve fast, reliable low-bandwidth sync.
  - Real-time WebSocket push notifications are not enabled; server status updates propagate via periodic connectivity checks and sync pulls.

## 16. Manual QA Checklist
See [docs/MANUAL-QA.md](docs/MANUAL-QA.md) for the step-by-step verification checklist.

## 17. Approximate Time Spent
Designed, implemented, tested, and documented iteratively across 8 structured engineering phases (~12–16 hours equivalent full-stack engineering effort).

## 18. Future Improvements
- Offline image/photo capture compressed and queued in IndexedDB with chunked upload.
- WebSocket / Server-Sent Events for real-time coordinator alert updates.
- Geospatial GPS coordinates & interactive map clustering for field issue heatmaps.
- Background Sync API (`SyncManager`) integration for browsers supporting background service-worker wakeups.

## 19. AI and Development-Tool Disclosure
AI-assisted software engineering tools were used during architecture planning, boilerplate scaffolding, TypeScript code generation, test authoring, and technical documentation review. All architecture, security controls, database models, synchronization rules, and test suites were verified by executing live builds, PostgreSQL-backed API tests, and frontend/IndexedDB tests.
