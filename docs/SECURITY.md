# Security Architecture

## 1. Authentication & Credential Hygiene
- Passwords are hashed using `bcryptjs` (12 salt rounds) and stored as `passwordHash` with `select: false` in Mongoose.
- `User.toJSON` and `User.toObject` strip `passwordHash` and `__v` on every serialization path.
- Online sessions issue signed JWTs stored in `HttpOnly`, `SameSite=Lax` cookies (`Secure=true` in production).
- Each user stores a `tokenVersion` counter; password changes, password resets, account rejections, and suspensions increment `tokenVersion`, immediately invalidating older JWT sessions.
- In production (`NODE_ENV=production`), `JWT_SECRET` must be explicitly provided at startup.

## 2. Initial Administrator Bootstrap
- On startup (or via `npm run seed`), `bootstrapInitialAdmin()` creates the first `ADMIN` **only when zero admins exist** in MongoDB, reading `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` from environment variables (for example, `admin@example.com` in documentation).
- The bootstrapped initial Administrator is created with `mustChangePassword: true` and is blocked from operational routes (`PASSWORD_CHANGE_REQUIRED`) until completing `POST /api/auth/change-password`.
- Public Administrator registration is strictly prohibited.

## 3. Approval Hierarchy & Role-Based Access Control (RBAC)
Every protected endpoint passes through:
1. `requireAuth`: Verifies JWT signature, checks `tokenVersion`, loads the user from MongoDB, and rejects any account whose `accountStatus !== 'APPROVED'` (`PENDING_APPROVAL`, `REJECTED`, `SUSPENDED`, `INACTIVE`).
2. `requirePasswordUpdated`: Ensures initial password updates are completed before accessing operational endpoints.
3. `requireRoles(...roles)` and service-level hierarchy enforcement:
   - **Administrator → Coordinators → Field Workers**:
   - Only `ADMIN` can approve, reject, suspend, reactivate, or manage Coordinators, or assign/transfer Workers between Coordinators.
   - An `APPROVED` `COORDINATOR` can approve, reject, suspend, or reactivate **only** Field Workers assigned to their own team, and can only access/triage reports belonging to their team.
   - `FIELD_WORKER` registration requires selecting an `APPROVED` Coordinator and starts as `PENDING_APPROVAL`.

## 4. Password Recovery Security
- `POST /api/auth/forgot-password` requires real SMTP configuration (`SMTP_HOST`, `EMAIL_FROM`). If unconfigured, the server truthfully returns `503 EMAIL_NOT_CONFIGURED`.
- Reset tokens are generated using 32 cryptographic random bytes, stored only as SHA-256 digests (`PasswordResetToken.tokenHash`), expire after `RESET_TOKEN_TTL_MINUTES` (default 30 min), and are single-use (`usedAt` timestamp).
- Responses never disclose whether an email address is registered.

## 5. Input Validation & Offline Session Security
- `helmet` sets secure HTTP headers and `sanitizeObject()` strips `$` MongoDB operators and `.` paths before Zod validation.
- Offline sessions cache minimal non-secret profile metadata in IndexedDB (`cachedUsers`) with `OFFLINE_SESSION_TTL_HOURS` expiration, no password hashes or JWTs, and immediate purge on logout or `401`/`403` responses.
