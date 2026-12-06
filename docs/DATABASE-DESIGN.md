# Database Design — PostgreSQL (Drizzle ORM) & IndexedDB

## 1. Server-Side Database (PostgreSQL / Drizzle ORM)

Defined in [schema.ts](../src/db/schema.ts) and managed via SQL migrations in `drizzle/`. All primary keys are PostgreSQL `uuid` (`DEFAULT gen_random_uuid()`), and all multi-table mutations run inside PostgreSQL ACID transactions via `withTransaction()`.

### 1.1 `users` Table
| Column | Type | Constraints / Index | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | Primary Key | Unique user identifier |
| `full_name` | `varchar(120)` | `NOT NULL` | Display name |
| `email` | `varchar(254)` | `NOT NULL UNIQUE` | Lowercased login identifier |
| `password_hash` | `text` | `NOT NULL` | bcrypt hash (12 rounds), omitted from API DTOs |
| `role` | `user_role` enum | `FIELD_WORKER \| COORDINATOR \| ADMIN`, indexed | RBAC role |
| `account_status` | `account_status` enum | `PENDING_APPROVAL \| APPROVED \| REJECTED \| SUSPENDED \| INACTIVE`, indexed | Account approval & activation gate |
| `assigned_coordinator_id` | `uuid` | `REFERENCES users(id) ON DELETE SET NULL`, indexed | Assigned team coordinator |
| `approved_by_id` | `uuid` | `REFERENCES users(id) ON DELETE SET NULL` | Reviewer who approved account |
| `approval_date` | `timestamptz` | Nullable | Approval timestamp |
| `rejected_by_id` | `uuid` | `REFERENCES users(id) ON DELETE SET NULL` | Reviewer who rejected account |
| `rejection_date` | `timestamptz` | Nullable | Rejection timestamp |
| `rejection_reason` | `varchar(500)` | Nullable | Mandatory reason for rejection/suspension |
| `must_change_password` | `boolean` | `NOT NULL DEFAULT false` | Forces initial admin password change |
| `token_version` | `integer` | `NOT NULL DEFAULT 0` | Invalidates older JWTs on reset/suspension |
| `last_login_at` | `timestamptz` | Nullable | Audit visibility |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Record lifecycle |

Compound indexes: `(role, account_status)` and `(assigned_coordinator_id, account_status)`.

### 1.2 `account_status_history` Table
Normalizes account lifecycle changes per user:
- `id` (`uuid` PK), `user_id` (`uuid` FK -> `users.id` ON DELETE CASCADE), `previous_status`, `new_status`, `changed_by_id` (FK -> `users.id`), `assigned_coordinator_id` (FK -> `users.id`), `reason`, `changed_at`.
- Index: `(user_id, changed_at)`.

### 1.3 `reports` Table
| Column | Type | Constraints / Index | Purpose |
| :--- | :--- | :--- | :--- |
| `id` | `uuid` | Primary Key | Server-assigned ID |
| `local_id` | `uuid` | `NOT NULL`, **Unique index** | Idempotency key across offline retries |
| `title` | `varchar(160)` | `NOT NULL` | Concise issue summary title |
| `category` | `report_category` enum | Water Supply, Equipment Damage, Service Interruption, Safety Concern, Maintenance, Other; indexed | Issue classification |
| `description` | `varchar(3000)` | `NOT NULL` | Detailed problem description |
| `location` | `varchar(300)` | `NOT NULL` | Site / asset location |
| `priority` | `report_priority` enum | Low, Medium, High, Critical; indexed | Triage urgency |
| `status` | `report_status` enum | Draft, Submitted, Assigned, In Progress, Resolved, Rejected, Reopened; indexed | Workflow state |
| `photo_data_url` | `text` | Nullable (`data:image/*`, max 450KB) | Compressed offline-ready photo evidence |
| `photo_name` | `varchar(180)` | Nullable | Original attachment file name |
| `reported_at` | `timestamptz` | `NOT NULL` | Field observation timestamp |
| `created_by_id` | `uuid` | `NOT NULL REFERENCES users(id) ON DELETE CASCADE`, indexed | Report owner |
| `assigned_to_id` | `uuid` | `REFERENCES users(id) ON DELETE SET NULL`, indexed | Currently assigned coordinator |
| `version` | `integer` | `NOT NULL DEFAULT 1 CHECK (version >= 1)` | Optimistic concurrency token |
| `rejection_reason` | `varchar(500)` | Nullable | Mandatory reason when rejected |
| `reopen_reason` | `varchar(500)` | Nullable | Mandatory reason when reopened |
| `correction_note` | `varchar(500)` | Nullable | Worker note upon resubmission |
| `last_synced_at` | `timestamptz` | Nullable | Last sync timestamp |
| `created_at`, `updated_at` | `timestamptz` | `NOT NULL DEFAULT now()` | Lifecycle timestamps |

Compound indexes: `(created_by_id, status, created_at)` and `(status, priority, created_at)`.

### 1.4 `report_status_history` Table
Normalizes report workflow transitions:
- `id` (`uuid` PK), `report_id` (`uuid` FK -> `reports.id` ON DELETE CASCADE), `previous_status`, `new_status`, `changed_by_id` (FK -> `users.id`), `reason`, `changed_at`.
- Index: `(report_id, changed_at)`.

### 1.5 `assignments` Table
Tracks both active and historical **Report Assignments** (`REPORT_ASSIGNMENT`) and **Coordinator-Worker Team Assignments** (`WORKER_COORDINATOR`):
- `id` (`uuid` PK), `assignment_type` enum, `report_id` (FK -> `reports.id` ON DELETE CASCADE), `worker_id` (FK -> `users.id` ON DELETE CASCADE), `assignee_id` (`NOT NULL` FK -> `users.id` ON DELETE RESTRICT), `assigned_by_id` (FK -> `users.id` ON DELETE SET NULL), `reason`, `is_active` (`boolean`), `assigned_at`, `unassigned_at`.
- Partial unique indexes guarantee at most one active assignment per report (`WHERE is_active = true AND assignment_type = 'REPORT_ASSIGNMENT'`) and per worker (`WHERE is_active = true AND assignment_type = 'WORKER_COORDINATOR'`).

### 1.6 `activities` Table
- `id` (`uuid` PK), `report_id` (nullable FK -> `reports.id` ON DELETE SET NULL), `actor_id` (`NOT NULL` FK -> `users.id` ON DELETE CASCADE), `actor_role`, `action`, `description`, `metadata` (`jsonb`), `timestamp`.
- Indexes: `(report_id, timestamp)`, `(actor_id, timestamp)`, `(action)`, `(timestamp)`.

### 1.7 `sync_logs` Table
- `id` (`uuid` PK), `report_local_id` (`uuid`), `report_id` (nullable FK -> `reports.id` ON DELETE SET NULL), `user_id` (`NOT NULL` FK -> `users.id` ON DELETE CASCADE), `operation` (`CREATE \| UPDATE \| SUBMIT \| RESUBMIT \| CONFLICT_CHECK`), `result` (`SUCCESS \| FAILED \| CONFLICT \| DUPLICATE_IDEMPOTENT`), `error_message`, `attempt_count` (`>= 1`), `timestamp`.
- Indexes: `(report_local_id)`, `(report_id)`, `(user_id, timestamp)`, `(result, timestamp)`.

### 1.8 `notifications` Table
- `id` (`uuid` PK), `recipient_id` (`NOT NULL` FK -> `users.id` ON DELETE CASCADE), `report_id` (nullable FK -> `reports.id` ON DELETE SET NULL), `actor_id` (nullable FK -> `users.id` ON DELETE SET NULL), `type` (`notification_type` enum), `title`, `message`, `is_read`, `read_at`, `created_at`.
- Indexes: `(recipient_id, is_read, created_at)`, `(report_id)`.

### 1.9 `password_reset_tokens` Table
- `id` (`uuid` PK), `user_id` (`NOT NULL` FK -> `users.id` ON DELETE CASCADE), `token_hash` (`NOT NULL UNIQUE` SHA-256 digest), `expires_at`, `used_at`, `created_at`.

---

## 2. Client-Side Database (IndexedDB via Dexie.js)
Database name: `offline_field_issue_tracker_db`
1. `reports`: `&localId, serverId, status, syncStatus, category, priority, createdById, updatedAt`
2. `syncQueue`: `++id, &localId, operation, status, retryCount, nextRetryAt, createdAt`
3. `activities`: `&activityId, reportId, reportLocalId, actorId, action, timestamp`
4. `cachedUsers`: `&id, expiresAt` (minimal non-secret profile + bounded offline TTL)
5. `syncMetadata`: `&key, updatedAt` (stores `lastSyncAt`, `lastKnownUserId`)

## 3. Connection Pooling & Transaction Strategy
- **Pooling**: `src/config/db.ts` caches a singleton pool on `globalThis` across warm serverless invocations, selecting `@neondatabase/serverless` `Pool` for Neon URLs and `pg.Pool` for standard PostgreSQL connections.
- **ACID Transactions**: Multi-table operations (user registration/approval, worker transfers, report workflow updates + assignments + notifications, batch offline sync, password reset) execute inside PostgreSQL `db.transaction(...)` blocks via `withTransaction()`.
