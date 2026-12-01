# Security Architecture

## 1. Authentication & Credential Hygiene
- Passwords are hashed using `bcryptjs` (12 salt rounds) and stored as `passwordHash` with `select: false` in Mongoose.
- `User.toJSON` and `User.toObject` strip `passwordHash` and `__v` on every serialization path.
- Online sessions issue signed JWTs stored in `HttpOnly`, `SameSite=Lax` cookies (`Secure=true` in production).
- In production (`NODE_ENV=production`), `JWT_SECRET` must be explicitly provided at startup; fallback dev secrets are never permitted in production.

## 2. Role-Based Access Control (RBAC)
Every protected endpoint passes through:
1. `requireAuth`: Verifies JWT signature, fetches the user record from MongoDB, and rejects `INACTIVE` accounts immediately (`403 Forbidden`) even if a previously valid cookie is presented.
2. `requireRoles(...roles)`: Enforces role permissions strictly on the backend (`FIELD_WORKER`, `COORDINATOR`, `ADMIN`).
3. Resource-level ownership and workflow guards inside services:
   - Public `POST /api/auth/register` hardcodes `role: 'FIELD_WORKER'` and ignores any client-supplied role/status.
   - Field workers can only read/edit/delete their own reports and cannot invoke coordinator workflow transitions.
   - Coordinators cannot access `Draft` reports or `/api/users` admin routes.
   - Administrators cannot change their own role, deactivate themselves, or deactivate/demote the last active administrator.

## 3. Input Validation & Injection Protection
- `helmet` sets secure HTTP headers.
- `CORS` restricts cross-origin requests with `credentials: true` to configured `CORS_ORIGIN`.
- Request bodies and query params pass through `sanitizeObject()` (stripping `$`-prefixed MongoDB operator keys, `.` paths, and `<`/`>` characters) and strict `Zod` schemas before reaching controllers.
- ObjectId route parameters are validated with `validateObjectIdParam()`.

## 4. Offline Session Security
- Offline access uses minimal cached profile metadata in IndexedDB with an explicit `OFFLINE_SESSION_TTL_HOURS` expiration.
- No password hashes or long-lived JWT tokens are placed in `localStorage` or `IndexedDB`.
- Logging out or receiving a server `401`/`403` clears the cached offline session immediately.
