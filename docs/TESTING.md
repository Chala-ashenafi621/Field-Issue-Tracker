# Testing & Quality Assurance Strategy

## 1. Test Frameworks & Isolation
- **Backend**: `Vitest` + `Supertest` running against an isolated temporary `mongod` instance (`backend/tests/helpers/testDb.ts`) spawned per test file on an ephemeral port and cleaned up automatically.
- **Frontend**: `Vitest` + `React Testing Library` + `jsdom` + `fake-indexeddb` for real IndexedDB / Dexie persistence testing.

## 2. Coverage Priorities

### Backend Tests (`backend/tests/`)
- `backend.test.ts`:
  - MongoDB connection and `/api/health`
  - Public field-worker registration (role escalation ignored, `passwordHash` omitted)
  - Login validation, invalid password rejection, inactive account rejection
  - RBAC enforcement across `FIELD_WORKER`, `COORDINATOR`, and `ADMIN`
  - Idempotent report creation via `localId`, workflow transition validation, mandatory rejection reasons
  - Offline batch sync idempotency (`DUPLICATE_IDEMPOTENT`) and server-authoritative conflict detection (`CONFLICT`)
- `security-and-workflows.test.ts`:
  - Cross-worker ownership protection (read, edit, delete)
  - Coordinator privacy boundary for `Draft` reports
  - Rejected report correction & explicit resubmission (`Rejected -> Submitted`)
  - Resolved report reopening (`Resolved -> Reopened`) with mandatory reason
  - Immediate session invalidation upon account deactivation
  - Activity log sanitization (no `passwordHash` or secrets logged)

### Frontend & Offline Sync Tests (`frontend/tests/`)
- `auth-and-navigation.test.tsx`:
  - Login & registration Zod form validation
  - Role-specific sidebar navigation separation
- `offline-sync.test.ts`:
  - Creating reports offline in IndexedDB + sync queue persistence
  - Skipping sync safely when offline
  - Automatic synchronization on connectivity restoration
  - Retry count & exponential backoff calculation on server failure
  - Recovery of interrupted `SYNCING` queue items (`recoverInterruptedSyncs`)
  - Server-authoritative `CONFLICT` preservation in IndexedDB
- `report-ui.test.tsx`:
  - Offline `ReportForm` submission into Dexie
  - `ReportsTable` search and filtering
  - `ConnectivityBadge` `server_unavailable` indicator

## 3. Running Tests
```bash
npm run test
npm run test:backend
npm run test:frontend
```
