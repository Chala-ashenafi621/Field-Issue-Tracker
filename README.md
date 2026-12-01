# Offline Field Issue Tracker

**NilePixel Technologies – Cohort 1 Graduation Project**

An offline-first, full-stack infrastructure issue reporting, triage, and synchronization platform built inside a single unified monorepo. Field workers can capture and manage infrastructure issues (broken water points, equipment damage, service interruptions, safety hazards, maintenance needs) even with zero internet connectivity, while coordinators and administrators manage workflows, users, and system health.

---

## 1. Problem Statement
Field technicians inspecting rural or remote public infrastructure frequently operate in areas with unreliable cellular coverage or complete network dead zones. Traditional online-only web applications fail in these environments—causing lost inspection data, duplicate submissions upon retry, or blocked field operations.

## 2. Project Objectives
- Enable uninterrupted field issue reporting both **online and offline** within a single Progressive Web App (PWA).
- Persist local reports and synchronization queues durably in **IndexedDB (Dexie.js)** across refreshes and restarts.
- Automatically synchronize queued reports to **MongoDB** when backend connectivity is verified, preventing duplicates via UUID idempotency and protecting coordinator-managed statuses via optimistic concurrency control.
- Enforce strict backend **Role-Based Access Control (RBAC)** across three distinct roles: **Field Worker**, **Coordinator**, and **Administrator**.

## 3. Main Features
- **Offline-First Reporting & PWA**: Service Worker app-shell caching, Web App Manifest, IndexedDB persistence (`reports`, `syncQueue`, `activities`, `cachedUsers`, `syncMetadata`), and real-time connectivity probing (`Online`, `Offline`, `Connecting`, `Server unavailable`).
- **Automatic Synchronization Engine**: Mutex-locked sync runner, exponential backoff retries, permanent vs. retryable error classification, interrupted-sync crash recovery, and server-authoritative conflict resolution.
- **Validated Issue Workflow**: `Draft → Submitted → Assigned → In Progress → Resolved`, plus `Rejected` (with mandatory reason and explicit worker correction/resubmission) and `Reopened` (with mandatory reason).
- **Three Role-Specific Dashboards**:
  - **Field Worker**: Overview KPIs, priority chart, My Reports, Create Report, Drafts, Synchronization Monitor, Activity History, Profile, Settings.
  - **Coordinator**: Operations Overview, category/priority charts, All Reports, Pending Review, Assigned, In Progress, Resolved, Rejected, Activity History, Profile.
  - **Administrator**: System Overview, User Management (create/edit/activate/deactivate/role changes with safeguards), Field Workers, Coordinators, All Reports, Activity Audit Log, Sync Monitoring, System Health, Settings.
- **Enterprise UI/UX**: Light & Dark mode, responsive desktop/tablet/mobile layout, search, multi-facet filtering, sorting, and pagination.

## 4. Technology Stack
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router v7, Axios, Lucide React, Dexie.js (IndexedDB), React Hook Form, Zod, Recharts, Service Worker / PWA.
- **Backend**: Node.js, Express 5, TypeScript, MongoDB, Mongoose 8, JWT (HTTP-only cookies), `bcryptjs`, Zod, Helmet, CORS.
- **Testing**: Vitest, React Testing Library, Supertest, `fake-indexeddb`, isolated `mongod` test harness.

## 5. System Architecture
Detailed architecture diagrams and design rationale are documented in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## 6. Folder Structure
```text
offline-field-issue-tracker/
├── frontend/
│   ├── public/               # manifest.json, service-worker.js, icons/
│   ├── src/
│   │   ├── components/       # common, dashboard, layout, reports, synchronization, ui
│   │   ├── pages/            # auth, worker, coordinator, admin, common
│   │   ├── layouts/          # DashboardLayout
│   │   ├── context/          # AuthContext, SyncContext, ThemeContext
│   │   ├── database/         # Dexie IndexedDB schema & offline reportStore
│   │   ├── sync/             # connectivity probe & syncEngine
│   │   ├── services/         # Axios API client & response normalizers
│   │   ├── routes/           # ProtectedRoute & role redirects
│   │   ├── validation/       # Zod form schemas
│   │   └── types/            # Shared frontend TypeScript models
│   └── tests/                # Frontend & offline sync tests
├── backend/
│   ├── src/
│   │   ├── config/           # env & MongoDB connection + optional transaction helper
│   │   ├── constants/        # Roles, categories, priorities, workflow transitions
│   │   ├── models/           # User, Report, Activity, SyncLog
│   │   ├── repositories/     # Mongoose data access layer
│   │   ├── services/         # Auth, User, Report, Sync, Activity, Dashboard logic
│   │   ├── controllers/      # Express HTTP controllers
│   │   ├── routes/           # Modular REST API routers
│   │   ├── middleware/       # JWT auth, RBAC, Zod validation, centralized error handler
│   │   ├── validators/       # Zod request schemas
│   │   ├── seeders/          # Environment-configured development seeder
│   │   └── utils/            # Sanitization, response envelope, AppError helpers
│   └── tests/                # Supertest + MongoDB integration & security tests
├── docs/                     # Technical documentation
├── scripts/                  # seed.ts entrypoint
├── .env.example
├── .gitignore
├── package.json              # Root npm workspaces & unified scripts
└── README.md
```

## 7. Database Design
MongoDB collections (`Users`, `Reports`, `Activities`, `SyncLogs`) and Dexie IndexedDB tables (`reports`, `syncQueue`, `activities`, `cachedUsers`, `syncMetadata`) are documented in [docs/DATABASE-DESIGN.md](docs/DATABASE-DESIGN.md).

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
- Local MongoDB (`mongod` v6/v7/v8) or a MongoDB Atlas connection string

### Installation
```bash
git clone <repository-url>
cd offline-field-issue-tracker
npm install
cp .env.example .env
```

### MongoDB Configuration
Update `.env` with your MongoDB URI:
- Local MongoDB: `MONGODB_URI=mongodb://127.0.0.1:27017/offline_field_issue_tracker`
- MongoDB Atlas: `MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>.mongodb.net/offline_field_issue_tracker?retryWrites=true&w=majority`

### Environment Variables
See [.env.example](.env.example) for all variables (`PORT`, `MONGODB_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `COOKIE_NAME`, `COOKIE_SECURE`, `CORS_ORIGIN`, `OFFLINE_SESSION_TTL_HOURS`, `ALLOW_SEED`, `SEED_*`, `VITE_API_BASE_URL`).

## 10. Seeding Demonstration Data (Development Only)
1. Ensure `NODE_ENV=development` and `ALLOW_SEED=true` in `.env`, with strong credentials set for `SEED_ADMIN_*`, `SEED_COORDINATOR_*`, `SEED_WORKER1_*`, and `SEED_WORKER2_*`.
2. Run:
   ```bash
   npm run seed
   ```
3. To create the initial Administrator in production without running the development seeder, provision the user via a one-off secure script or administrative setup with `ALLOW_SEED=false` and a strong `JWT_SECRET`.

## 11. Running Frontend & Backend
```bash
# Start both backend (port 5000) and frontend (port 5173) concurrently
npm run dev

# Or run individually
npm run dev:backend
npm run dev:frontend

# Production build & typecheck
npm run lint
npm run build
```

## 12. Running Automated Tests
```bash
# Run all backend and frontend tests
npm run test

# Or run workspace suites individually
npm run test:backend
npm run test:frontend
```
See [docs/TESTING.md](docs/TESTING.md) for full test coverage details.

## 13. Offline Functionality & Synchronization Strategy
- Offline reports receive a client UUID (`localId`) and are stored immediately in IndexedDB (`db.reports` and `db.syncQueue`).
- The connectivity service probes `GET /api/health` in addition to listening to browser `online`/`offline` events.
- When connectivity returns, `syncEngine.ts` recovers any interrupted `SYNCING` records, uploads batches idempotently to `POST /api/sync/reports`, handles conflicts via `version` and server-authoritative statuses, and pulls updated statuses.
- See [docs/SYNC-STRATEGY.md](docs/SYNC-STRATEGY.md) and [docs/API.md](docs/API.md).

## 14. Security Approach
HTTP-only JWT cookies, `bcryptjs` password hashing, backend RBAC middleware, NoSQL operator sanitization, Zod schema validation, last-active-admin safeguards, and bounded offline session caching are detailed in [docs/SECURITY.md](docs/SECURITY.md).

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
AI-assisted software engineering tools were used during architecture planning, boilerplate scaffolding, TypeScript code generation, test authoring, and technical documentation review. All architecture, security controls, database models, synchronization rules, and test suites were verified by executing live builds, MongoDB-backed API tests, and frontend/IndexedDB tests.
