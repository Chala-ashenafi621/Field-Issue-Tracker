# System Architecture — Offline Field Issue Tracker

## 1. Overview
The **Offline Field Issue Tracker** is a unified, offline-first full-stack web application built inside ONE single root project folder (`offline-field-issue-tracker/`), organized strictly by functional layers rather than separate frontend/backend directories. Field workers inspect water points, power substations, clinic infrastructure, and roads in areas with intermittent or absent internet connectivity.

## 2. High-Level Component Diagram
```text
+-------------------------------------------------------------------+
|                     Frontend PWA (React 18 + Vite)                |
|                                                                   |
|  [Role Dashboards: Worker | Coordinator | Admin]                  |
|         |                                                         |
|  [AuthContext]  [SyncContext]  [ReportForm / Table / Detail]      |
|         |              |                     |                    |
|         |       [Connectivity Probe]         |                    |
|         |       (navigator.onLine +          |                    |
|         |        GET /api/health)            |                    |
|         |              |                     |                    |
|         +--------------+---------------------+                    |
|                        |                                          |
|               [Dexie.js / IndexedDB]                              |
|     (reports, syncQueue, activities, cachedUsers, syncMetadata)   |
|                        |                                          |
|              [Sync Engine (Mutex + Backoff)]                      |
+------------------------|------------------------------------------+
                         | HTTPS / REST JSON + HTTP-only Cookie
                         v
+-------------------------------------------------------------------+
|         Backend API (Express + TypeScript + Vercel Serverless)    |
|                                                                   |
|  [Helmet + CORS + CookieParser + Sanitizer + Zod Validation]      |
|         |                                                         |
|  [JWT Auth Middleware] -> [RBAC Middleware (Role Enforcement)]    |
|         |                                                         |
|  [Routes -> Controllers -> Services -> Repositories -> Drizzle]   |
+------------------------|------------------------------------------+
                         | Pooled Connection (DATABASE_URL)
                         v
+-------------------------------------------------------------------+
|           PostgreSQL (Neon Serverless / Local Postgres)           |
|   Tables: users | account_status_history | reports |              |
|   report_status_history | assignments | activities |              |
|   sync_logs | notifications | password_reset_tokens               |
+-------------------------------------------------------------------+
```

## 3. Unified Single-Root Organization
- `public/`: Static PWA assets (`manifest.json`, `service-worker.js`, `icons/`).
- `api/index.ts` & `vercel.json`: Vercel serverless entrypoint wrapping the Express app with lazy singleton DB initialization + static Vite asset routing.
- `drizzle/` & `drizzle.config.ts`: Drizzle Kit SQL migrations and schema configuration.
- `src/components/`, `src/pages/`, `src/layouts/`, `src/hooks/`, `src/context/`, `src/database/`, `src/sync/`, `src/validation/`: React 18 + TypeScript + Vite + Tailwind CSS + Dexie.js offline client.
- `src/config/`, `src/constants/`, `src/db/`, `src/repositories/`, `src/services/`, `src/controllers/`, `src/routes/`, `src/middleware/`, `src/validators/`, `src/seeders/`, `src/app.ts`, `src/server.ts`: Node.js + Express + Drizzle ORM + JWT REST API (which also serves `dist/public/` in standalone Node mode).
- `scripts/seed.ts`: Environment-driven development data seeder.
- `tests/`: Unified Vitest suite covering PostgreSQL API/security integration tests (`node` environment via `@electric-sql/pglite` or `DATABASE_TEST_URL`) and UI/IndexedDB offline sync tests (`jsdom` + `fake-indexeddb`).

## 4. Architectural Decisions
1. **Single-Root Unified Application**: One root `package.json` runs `dev`, `build` (`tsc -p tsconfig.server.json && vite build`), `start`, `test`, `seed`, and `db:*` Drizzle commands. On Vercel, `dist/public/` is served from the edge CDN while `/api/*` rewrites to `api/index.ts`.
2. **Offline-First Write Path**: Field worker report creation and draft editing always write to IndexedDB first with a client-generated UUID (`localId`) and enqueue a sync item.
3. **Layered Backend & Drizzle ORM**: Controllers remain thin HTTP adapters; Services encapsulate workflow rules, idempotency, RBAC checks, notifications, assignments, and ACID transactions; Repositories isolate Drizzle PostgreSQL queries.
4. **True Connectivity Detection**: Combines browser `online`/`offline` events with `GET /api/health` probes to distinguish `Online`, `Offline`, `Connecting`, and `Server unavailable`.
