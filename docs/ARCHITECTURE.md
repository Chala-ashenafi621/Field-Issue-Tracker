# System Architecture — Offline Field Issue Tracker

## 1. Overview
The **Offline Field Issue Tracker** is a unified, offline-first full-stack web application built inside a single npm workspace monorepo (`frontend/` + `backend/`). It solves the reliability gap when field workers inspect water points, power substations, clinic infrastructure, and roads in areas with intermittent or absent internet connectivity.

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

## 3. Monorepo Structure
- `frontend/`: React 18, TypeScript, Tailwind CSS, React Router v7, Axios, Dexie.js, React Hook Form + Zod, Recharts, Service Worker (`public/service-worker.js`), and PWA Web Manifest (`public/manifest.json`).
- `backend/`: Express 5, TypeScript, Mongoose 8, JWT (`jsonwebtoken`), `bcryptjs`, Zod, Helmet.
- `scripts/seed.ts`: Environment-driven development data seeder.
- `docs/`: Architecture, schema, synchronization, API, security, testing, assumptions, and QA documentation.

## 4. Architectural Decisions
1. **Single-Origin Monorepo**: Root `package.json` orchestrates `dev`, `build`, `test`, and `seed` across both workspaces, with Vite proxying `/api` to Express in development.
2. **Offline-First Write Path**: Field worker report creation and draft editing always write to IndexedDB first with a client-generated UUID (`localId`) and enqueue a sync item. If the backend is reachable, the sync engine immediately uploads the batch; if offline, the report persists safely across page refreshes and browser restarts.
3. **Layered Backend**: Controllers remain thin HTTP adapters; Services encapsulate workflow rules, idempotency, RBAC checks, and audit logging; Repositories isolate Mongoose queries.
4. **True Connectivity Detection**: `navigator.onLine` only reflects NIC/OS link state. The app combines `online`/`offline` browser events with active probes to `GET /api/health` to distinguish `Online`, `Offline`, `Connecting`, and `Server unavailable`.
