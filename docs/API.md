# REST API Reference

Base URL: `/api`
Response envelope:
- Success: `{ "success": true, "data": ..., "message"?: "...", "meta"?: { ... } }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details"?: [...] } }`

## 1. Health
- `GET /api/health` (Public): Returns `{ status, uptimeSeconds, database, timestamp }`.

## 2. Authentication (`/api/auth`)
- `GET /api/auth/coordinators` (Public): Returns approved Coordinators (`_id`, `fullName`) for Field Worker registration.
- `POST /api/auth/register` (Public): Registers a `FIELD_WORKER` (requires valid approved `assignedCoordinatorId`) or `COORDINATOR` with `PENDING_APPROVAL` status. Rejects `ADMIN`.
- `POST /api/auth/login` (Public): Authenticates `APPROVED` accounts and sets HTTP-only JWT cookie; returns structured `403` status errors for `PENDING_APPROVAL`, `REJECTED`, `SUSPENDED`, or `INACTIVE`.
- `POST /api/auth/forgot-password` (Public): Sends single-use SHA-256 hashed reset link via configured SMTP (`503 EMAIL_NOT_CONFIGURED` if SMTP is unset).
- `POST /api/auth/reset-password` (Public): Validates `{ token, password }`, updates password, invalidates token & prior sessions.
- `POST /api/auth/logout` (Auth): Clears auth cookie and logs `USER_LOGGED_OUT`.
- `GET /api/auth/me` (Auth): Returns current authenticated user profile.
- `POST /api/auth/change-password` (Auth): Verifies current password, updates password, clears `mustChangePassword`, rotates JWT cookie.

## 3. User & Approval Hierarchy Management (`/api/users`)
All endpoints require `requireAuth` + `requirePasswordUpdated`.
- `GET /api/users/assignees` (`COORDINATOR | ADMIN`): Approved coordinators/admins for report assignment.
- `GET /api/users` (`COORDINATOR | ADMIN`): Admin lists/filters all users (`role`, `accountStatus`, `assignedCoordinator`, `search`); Coordinator lists ONLY their assigned team's workers.
- `GET /api/users/:id` (`COORDINATOR | ADMIN`): Team-scoped for Coordinator, unrestricted for Admin.
- `POST /api/users` (`ADMIN`): Provision approved account.
- `PATCH /api/users/:id` (`ADMIN`): Update `fullName` / `email`.
- `PATCH /api/users/:id/status` (`COORDINATOR | ADMIN`): Approve, reject (mandatory reason), suspend (mandatory reason), or deactivate/reactivate. Coordinators may only manage workers assigned to their own team.
- `PATCH /api/users/:id/coordinator` (`ADMIN`): Assign or transfer a Field Worker to an approved Coordinator.
- `PATCH /api/users/:id/role` (`ADMIN`): Change role (safeguards self-role change & last active admin).

## 4. Reports (`/api/reports`)
- `GET /api/reports` (Auth): Role- and team-scoped report listing.
- `GET /api/reports/:id` (Auth): Ownership/team-checked report details.
- `POST /api/reports` (Auth): Create `Draft` or `Submitted` report (idempotent by `localId` UUID).
- `PUT /api/reports/:id` (Owner / Admin): Edit `Draft`, or explicitly correct & resubmit `Rejected` (`resubmit: true`).
- `PATCH /api/reports/:id/status` (Role & team checked): Workflow transitions with mandatory `assignedTo` / `reason`.
- `DELETE /api/reports/:id` (Owner / Admin): Deletes `Draft` reports only.

## 5. Synchronization, Activities, Notifications & Dashboards
- `POST /api/sync/reports`, `GET /api/sync/status`, `GET /api/sync/logs`
- `GET /api/activities`, `GET /api/activities/:reportId`
- `GET /api/notifications`, `PATCH /api/notifications/:id/read`, `PATCH /api/notifications/read-all`
- `GET /api/dashboard/worker`, `GET /api/dashboard/coordinator`, `GET /api/dashboard/admin`
