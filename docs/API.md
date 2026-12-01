# REST API Reference

Base URL: `/api`
Response envelope:
- Success: `{ "success": true, "data": ..., "message"?: "...", "meta"?: { ... } }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details"?: [...] } }`

## 1. Health
- `GET /api/health` (Public): Returns `{ status, uptimeSeconds, database, timestamp }`.

## 2. Authentication (`/api/auth`)
- `POST /api/auth/register` (Public): Creates a `FIELD_WORKER` account (`fullName`, `email`, `password`) and sets HTTP-only JWT cookie.
- `POST /api/auth/login` (Public): Authenticates active user (`email`, `password`) and sets HTTP-only JWT cookie.
- `POST /api/auth/logout` (Auth): Clears auth cookie and logs `USER_LOGGED_OUT`.
- `GET /api/auth/me` (Auth): Returns current authenticated user profile.

## 3. User Management (`/api/users`)
- `GET /api/users/assignees` (`COORDINATOR | ADMIN`): Lists active coordinators/admins (`_id`, `fullName`, `role`) for report assignment.
- `GET /api/users` (`ADMIN`): Paginated user list with `role`, `accountStatus`, `search` filters.
- `GET /api/users/:id` (`ADMIN`): Get user by ID.
- `POST /api/users` (`ADMIN`): Create `FIELD_WORKER`, `COORDINATOR`, or `ADMIN` account.
- `PATCH /api/users/:id` (`ADMIN`): Update `fullName` / `email`.
- `PATCH /api/users/:id/status` (`ADMIN`): Activate or deactivate account (safeguards last active admin & self-deactivation).
- `PATCH /api/users/:id/role` (`ADMIN`): Change role (safeguards self-role change & last active admin).

## 4. Reports (`/api/reports`)
- `GET /api/reports` (Auth): Role-scoped list with `status`, `category`, `priority`, `assignedTo`, `createdBy`, `search`, `sortBy`, `sortOrder`, `page`, `limit`.
- `GET /api/reports/:id` (Auth): Role- and ownership-checked report details.
- `POST /api/reports` (Auth): Create `Draft` or `Submitted` report. Idempotent by `localId` UUID.
- `PUT /api/reports/:id` (Owner / Admin): Edit `Draft`, or explicitly correct & resubmit `Rejected` (`resubmit: true`). Enforces optimistic `version`.
- `PATCH /api/reports/:id/status` (Role-checked): Workflow status transitions with mandatory `assignedTo` for `Assigned` and mandatory `reason` for `Rejected`/`Reopened`.
- `DELETE /api/reports/:id` (Owner / Admin): Deletes `Draft` reports only.

## 5. Synchronization (`/api/sync`)
- `POST /api/sync/reports` (Auth): Batch sync up to 50 local reports. Returns per-item outcomes (`SYNCED`, `DUPLICATE_IDEMPOTENT`, `CONFLICT`, `FAILED`) and `serverUpdates`.
- `GET /api/sync/status` (Auth): Sync log aggregate counters and last sync timestamp.
- `GET /api/sync/logs` (Auth): Paginated sync logs (scoped to user unless `ADMIN`).

## 6. Activities (`/api/activities`)
- `GET /api/activities` (Auth): Role-scoped activity audit stream.
- `GET /api/activities/:reportId` (Auth): Activity stream for a specific report.

## 7. Dashboards (`/api/dashboard`)
- `GET /api/dashboard/worker` (`FIELD_WORKER | ADMIN`)
- `GET /api/dashboard/coordinator` (`COORDINATOR | ADMIN`)
- `GET /api/dashboard/admin` (`ADMIN`)
