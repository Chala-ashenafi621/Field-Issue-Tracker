# Synchronization Strategy — Offline Field Issue Tracker

## 1. Core Principles
1. **Report Workflow Status vs. Synchronization Status**: These are stored independently.
   - Workflow Status: `Draft`, `Submitted`, `Assigned`, `In Progress`, `Resolved`, `Rejected`, `Reopened`.
   - Sync Status: `PENDING`, `SYNCING`, `SYNCED`, `FAILED`.
2. **Idempotency via Stable UUID (`localId`)**: Every report created in the browser is assigned a `crypto.randomUUID()` before saving to IndexedDB. PostgreSQL enforces a unique index (`reports_local_id_uidx`) on `reports.local_id`.
3. **Server-Authoritative Workflow**: Field workers cannot overwrite coordinator-controlled statuses (`Assigned`, `In Progress`, `Resolved`, `Reopened`).

## 2. Synchronization Lifecycle
1. **Detection**:
   - Browser `online` / `offline` events + periodic 20-second `GET /api/health` probes determine whether the backend API is truly reachable (`online` vs `server_unavailable` vs `offline`).
2. **Startup & Crash Recovery**:
   - Before syncing, `recoverInterruptedSyncs()` resets any `syncQueue` or `reports` entries left in `SYNCING` (e.g., if the browser tab closed mid-request) back to `PENDING`.
3. **Mutual Exclusion**:
   - A singleton in-memory promise (`syncInFlight`) prevents concurrent synchronization runs.
4. **Push Phase (`POST /api/sync/reports`)**:
   - Eligible queue items (`!permanentFailure`, `retryCount < maxRetries`, `nextRetryAt <= now`) are sent in a batch.
   - Backend evaluates each item inside PostgreSQL ACID transactions:
     - **New `localId`**: Creates report + initial `report_status_history` in PostgreSQL (restricting initial status to `Draft` or `Submitted`), writes `sync_logs(SUCCESS)` and `activities`, returns `outcome: "SYNCED"`.
     - **Duplicate `CREATE`/`SUBMIT` retry**: Returns existing server record, writes `sync_logs(DUPLICATE_IDEMPOTENT)`, returns `outcome: "DUPLICATE_IDEMPOTENT"`. No duplicate row is created.
     - **Conflict (`CONFLICT`)**: Triggered if the server report is already in a coordinator-controlled state or if `client.baseVersion < server.version`. Server state is preserved, `sync_logs(CONFLICT)`, `notifications(SYNC_CONFLICT)`, and `activities(SYNC_CONFLICT)` are written atomically, and the authoritative server record is returned to the client with an explanatory conflict message.
     - **Eligible Update / Resubmit**: Updates `Draft` or transitions `Rejected -> Submitted` (`RESUBMIT`), increments `version`, records `report_status_history` when transitioning, and writes `sync_logs(SUCCESS)`.
5. **Pull Phase (`GET /api/reports?limit=100`)**:
   - After pushing local changes, the client fetches recent authorized server reports and calls `mergeServerReports()`.
   - Any report currently waiting in the local `syncQueue` is **not** overwritten by the pull until its sync/conflict check completes.

## 3. Retry & Exponential Backoff Policy
- Backoff formula: `min(60000 ms, 1500 ms * 2^(retryCount - 1))`.
- Maximum automatic retries: `5`.
- **Retryable failures** (network timeout, HTTP 5xx): remain retryable until `maxRetries` is reached.
- **Permanent failures** (HTTP 400 validation error, 401/403 authorization error): flagged `permanentFailure: true` so the engine does not endlessly hammer the server with invalid payloads. The report stays in IndexedDB as `FAILED` with its error message so the user can inspect, fix, and manually click **Retry**.
