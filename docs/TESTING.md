# Testing & Quality Assurance Strategy

## 1. Test Frameworks & Isolation
- **Backend**: `Vitest` + `Supertest` running against an isolated temporary `mongod` instance (`backend/tests/helpers/testDb.ts`) spawned per test file on an ephemeral port and cleaned up automatically.
- **Frontend**: `Vitest` + `React Testing Library` + `jsdom` + `fake-indexeddb` for real IndexedDB / Dexie persistence testing.

## 2. Coverage Priorities

### API & Security Tests (`tests/`)
- `tests/backend.test.ts`:
  - MongoDB connection and `/api/health`
  - Public field-worker registration (role escalation ignored, `passwordHash` omitted)
  - Login validation, invalid password rejection, inactive account rejection
  - RBAC enforcement across `FIELD_WORKER`, `COORDINATOR`, and `ADMIN`
  - Idempotent report creation via `localId`, workflow transition validation, mandatory rejection reasons
  - Offline batch sync idempotency (`DUPLICATE_IDEMPOTENT`) and server-authoritative conflict detection (`CONFLICT`)
- `tests/approval-and-recovery.test.ts`:
  - Coordinator registration -> `PENDING_APPROVAL` -> blocked login -> Admin approval -> login & dashboard access
  - Field Worker registration under approved Coordinator -> `PENDING_APPROVAL` -> assigned Coordinator approval -> reporting access
  - Cross-team Coordinator isolation (cannot approve or view another Coordinator's workers or reports)
  - Administrator transfer of workers between Coordinators
  - Rejected/suspended account blocks with rejection reasons & initial Admin mandatory password change
  - Forgot-password `503 EMAIL_NOT_CONFIGURED` check, SHA-256 token hashing, expiration, single-use invalidation, and JWT session revocation
- `tests/security-and-workflows.test.ts`:
  - Cross-worker ownership protection (read, edit, delete)
  - Coordinator privacy boundary for `Draft` reports
  - Rejected report correction & explicit resubmission (`Rejected -> Submitted`)
  - Resolved report reopening (`Resolved -> Reopened`) with mandatory reason
  - Immediate session invalidation upon account deactivation
  - Activity log sanitization (no `passwordHash` or secrets logged)

### UI & Offline Synchronization Tests (`tests/`)
- `tests/auth-and-navigation.test.tsx`:
  - Login & registration Zod form validation
  - Role-specific sidebar navigation separation
- `tests/offline-sync.test.ts`:
  - Creating reports offline in IndexedDB + sync queue persistence
  - Skipping sync safely when offline
  - Automatic synchronization on connectivity restoration
  - Retry count & exponential backoff calculation on server failure
  - Recovery of interrupted `SYNCING` queue items (`recoverInterruptedSyncs`)
  - Server-authoritative `CONFLICT` preservation in IndexedDB
- `tests/report-ui.test.tsx`:
  - Offline `ReportForm` submission into Dexie
  - `ReportsTable` search and filtering
  - `ConnectivityBadge` `server_unavailable` indicator

## 3. Running Tests
```bash
npm run test
```
