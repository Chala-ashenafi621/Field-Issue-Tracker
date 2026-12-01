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
|                  Backend API (Node.js + Express + TS)             |
|                                                                   |
|  [Helmet + CORS + CookieParser + Sanitizer + Zod Validation]      |
|         |                                                         |
|  [JWT Auth Middleware] -> [RBAC Middleware (Role Enforcement)]    |
|         |                                                         |
|  [Routes -> Controllers -> Services -> Repositories -> Mongoose]  |
+------------------------|------------------------------------------+
                         |
                         v
+-------------------------------------------------------------------+
|                  MongoDB (Local or Atlas)                         |
|         Collections: Users | Reports | Activities | SyncLogs      |
+-------------------------------------------------------------------+
```

## 3. Unified Single-Root Organization
- `public/`: Static PWA assets (`manifest.json`, `service-worker.js`, `icons/`).
- `src/components/`, `src/pages/`, `src/layouts/`, `src/hooks/`, `src/context/`, `src/database/`, `src/sync/`, `src/validation/`: React 18 + TypeScript + Vite + Tailwind CSS + Dexie.js offline client.
- `src/config/`, `src/constants/`, `src/models/`, `src/repositories/`, `src/services/`, `src/controllers/`, `src/routes/`, `src/middleware/`, `src/validators/`, `src/seeders/`, `src/app.ts`, `src/server.ts`: Node.js + Express 5 + Mongoose 8 + JWT REST API (which also serves the Vite production bundle from `dist/public/`).
- `scripts/seed.ts`: Environment-driven development data seeder.
- `tests/`: Unified Vitest suite covering MongoDB API/security integration tests (`node` environment) and UI/IndexedDB offline sync tests (`jsdom` + `fake-indexeddb`).
- `docs/`: Architecture, schema, synchronization, API, security, testing, assumptions, and QA documentation.

## 4. Architectural Decisions
1. **Single-Root Unified Application**: One root `package.json` runs `dev` (`tsx watch` + `vite`), `build` (`tsc -p tsconfig.server.json && vite build`), `start` (Express serving both `/api/*` and `dist/public/`), `test`, and `seed`. In development, Vite proxies `/api` requests to Express on port `5000`.
2. **Offline-First Write Path**: Field worker report creation and draft editing always write to IndexedDB first with a client-generated UUID (`localId`) and enqueue a sync item. If the backend is reachable, the sync engine immediately uploads the batch; if offline, the report persists safely across page refreshes and browser restarts.
3. **Layered Backend**: Controllers remain thin HTTP adapters; Services encapsulate workflow rules, idempotency, RBAC checks, and audit logging; Repositories isolate Mongoose queries.
4. **True Connectivity Detection**: `navigator.onLine` only reflects NIC/OS link state. The app combines `online`/`offline` browser events with active probes to `GET /api/health` to distinguish `Online`, `Offline`, `Connecting`, and `Server unavailable`.
