# Database Design — MongoDB & IndexedDB

## 1. Server-Side Database (MongoDB / Mongoose)

### 1.1 `Users` Collection
| Field | Type | Constraints / Index | Purpose |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Unique user identifier |
| `fullName` | String | Required, 2–120 chars | Display name |
| `email` | String | Required, Unique index, lowercase | Login identifier |
| `passwordHash` | String | Required, `select: false` | bcrypt hash (12 rounds), omitted from JSON |
| `role` | Enum | `FIELD_WORKER \| COORDINATOR \| ADMIN`, indexed | RBAC role |
| `accountStatus` | Enum | `ACTIVE \| INACTIVE`, indexed | Account activation gate |
| `lastLoginAt` | Date | Optional | Audit visibility |
| `createdAt`, `updatedAt` | Date | Mongoose timestamps | Record lifecycle |

### 1.2 `Reports` Collection
| Field | Type | Constraints / Index | Purpose |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Server-assigned ID |
| `localId` | String (UUID) | Required, **Unique index** | Idempotency key across offline retries |
| `title` | String | Required, 3–160 chars | Concise issue summary title |
| `category` | Enum | Water Supply, Equipment Damage, Service Interruption, Safety Concern, Maintenance, Other; indexed | Issue classification |
| `description` | String | Required, 5–3000 chars | Detailed problem description |
| `location` | String | Required, 2–300 chars | Site / asset location |
| `priority` | Enum | Low, Medium, High, Critical; indexed | Triage urgency |
| `status` | Enum | Draft, Submitted, Assigned, In Progress, Resolved, Rejected, Reopened; indexed | Workflow state |
| `photoDataUrl` | String | Optional (`data:image/*`, max 450KB) | Compressed offline-ready photo evidence |
| `photoName` | String | Optional | Original attachment file name |
| `reportedAt` | Date | Required | Field observation timestamp |
| `createdBy` | ObjectId (User) | Required, indexed | Report owner |
| `assignedTo` | ObjectId (User) | Optional, indexed | Assigned coordinator |
| `version` | Number | Default 1, min 1 | Optimistic concurrency token |
| `rejectionReason` | String | Optional | Mandatory reason when rejected |
| `reopenReason` | String | Optional | Mandatory reason when reopened |
| `correctionNote` | String | Optional | Worker note upon resubmission |
| `lastSyncedAt` | Date | Optional | Last sync timestamp |
| `statusHistory` | Array | `{ previousStatus, newStatus, changedBy, reason, changedAt }` | Embedded workflow transition audit |
| `createdAt`, `updatedAt` | Date | Compound indexes `(createdBy, status, createdAt)` and `(status, priority, createdAt)` | Fast dashboard queries |

### 1.3 `Activities` Collection
| Field | Type | Constraints / Index | Purpose |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Unique activity ID |
| `reportId` | ObjectId (Report) | Nullable, indexed | Associated report |
| `actorId` | ObjectId (User) | Required, indexed | User performing action |
| `actorRole` | Enum | User role snapshot | Role at event time |
| `action` | Enum | `USER_*`, `REPORT_*`, `SYNC_*`, indexed | Standardized event verb |
| `description` | String | Required | Human-readable summary |
| `metadata` | Mixed | Sanitized (strips secrets/tokens) | Contextual metadata |
| `timestamp` | Date | Required, indexed (`-1`) | Event timestamp |

### 1.4 `SyncLogs` Collection
| Field | Type | Constraints / Index | Purpose |
| :--- | :--- | :--- | :--- |
| `_id` | ObjectId | Primary Key | Sync log identifier |
| `reportLocalId` | String | Required, indexed | Client report UUID |
| `reportId` | ObjectId (Report) | Nullable, indexed | Server report reference |
| `userId` | ObjectId (User) | Required, indexed | Synchronizing user |
| `operation` | Enum | CREATE, UPDATE, SUBMIT, RESUBMIT, CONFLICT_CHECK | Sync operation type |
| `result` | Enum | SUCCESS, FAILED, CONFLICT, DUPLICATE_IDEMPOTENT; indexed | Sync outcome |
| `errorMessage` | String | Optional | Failure or conflict diagnostic |
| `attemptCount` | Number | Default 1 | Retry attempt counter |
| `timestamp` | Date | Required, indexed | Execution timestamp |

## 2. Client-Side Database (IndexedDB via Dexie.js)
Database name: `offline_field_issue_tracker_db`
1. `reports`: `&localId, serverId, status, syncStatus, category, priority, createdById, updatedAt`
2. `syncQueue`: `++id, &localId, operation, status, retryCount, nextRetryAt, createdAt`
3. `activities`: `&activityId, reportId, reportLocalId, actorId, action, timestamp`
4. `cachedUsers`: `&id, expiresAt` (minimal non-secret profile + bounded offline TTL)
5. `syncMetadata`: `&key, updatedAt` (stores `lastSyncAt`, `lastKnownUserId`)

## 3. Transaction Strategy
`withOptionalTransaction()` inspects MongoDB topology via `hello` command:
- When running against a replica set or MongoDB Atlas, multi-document operations (e.g., creating/updating a report + recording an activity + recording a sync log) run inside an ACID Mongoose `ClientSession` transaction.
- When running against a standalone local `mongod` in development, operations execute sequentially without crashing on replica-set-only transaction errors.
