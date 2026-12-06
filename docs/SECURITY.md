# Security Architecture

## 1. Authentication & Credential Hygiene
- Passwords are hashed using `bcryptjs` (12 salt rounds) and stored in `users.password_hash`.
- Serializers in [serializers.ts](../src/db/serializers.ts) exclude `passwordHash` on every API response path.
- Online sessions issue signed JWTs stored in `HttpOnly`, `SameSite=Lax` cookies (`Secure=true` in production).
- Each user stores a `token_version` counter; password changes, password resets, account rejections, and suspensions increment `token_version`, immediately invalidating older JWT sessions.
- In production (`NODE_ENV=production`), `JWT_SECRET` must be explicitly provided at startup.

## 2. Initial Administrator Bootstrap
- On startup (and lazy serverless cold-start initialization, or via `npm run seed`), `bootstrapInitialAdmin()` creates the first `ADMIN` **only when zero admins exist** in PostgreSQL, reading `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` from environment variables.
- The bootstrapped initial Administrator is created with `mustChangePassword: true` and is blocked from operational routes (`PASSWORD_CHANGE_REQUIRED`) until completing `POST /api/auth/change-password`.
- Public Administrator registration is strictly prohibited.

## 3. Approval Hierarchy & Role-Based Access Control (RBAC)
Every protected endpoint passes through:
1. `requireAuth`: Verifies JWT signature, checks `tokenVersion`, loads the user from PostgreSQL, and rejects any account whose `accountStatus !== 'APPROVED'` (`PENDING_APPROVAL`, `REJECTED`, `SUSPENDED`, `INACTIVE`).
2. `requirePasswordUpdated`: Ensures initial password updates are completed before accessing operational endpoints.
3. `requireRoles(...roles)` and service-level hierarchy enforcement:
   - **Administrator → Coordinators → Field Workers**:
   - Only `ADMIN` can approve, reject, suspend, reactivate, or manage Coordinators, or assign/transfer Workers between Coordinators.
   - An `APPROVED` `COORDINATOR` can approve, reject, suspend, or reactivate **only** Field Workers assigned to their own team, and can only access/triage reports belonging to their team.
   - `FIELD_WORKER` registration requires selecting an `APPROVED` Coordinator and starts as `PENDING_APPROVAL`.

## 4. Password Recovery Security
- `POST /api/auth/forgot-password` requires real SMTP configuration (`SMTP_HOST`, `EMAIL_FROM`). If unconfigured, the server truthfully returns `503 EMAIL_NOT_CONFIGURED`.
- Reset tokens are generated using 32 cryptographic random bytes, stored only as SHA-256 digests (`password_reset_tokens.token_hash`), expire after `RESET_TOKEN_TTL_MINUTES` (default 30 min), and are single-use (`used_at` timestamp).
- Responses never disclose whether an email address is registered.

## 5. Input Validation, Parameterized SQL & Offline Session Security
- Drizzle ORM executes parameterized PostgreSQL queries, eliminating SQL injection risks.
- `helmet` sets secure HTTP headers and `sanitizeObject()` strips unexpected `$`/`.` keys and HTML angle brackets before Zod schema validation (including UUID validation on route parameters and foreign-key inputs).
- Offline sessions cache minimal non-secret profile metadata in IndexedDB (`cachedUsers`) with `OFFLINE_SESSION_TTL_HOURS` expiration, no password hashes or JWTs, and immediate purge on logout or `401`/`403` responses.
