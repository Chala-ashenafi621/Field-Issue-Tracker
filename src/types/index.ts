export const ROLES = ['FIELD_WORKER', 'COORDINATOR', 'ADMIN'] as const;
export type UserRole = (typeof ROLES)[number];

export const ACCOUNT_STATUSES = [
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'SUSPENDED',
  'INACTIVE',
] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const REPORT_CATEGORIES = [
  'Water Supply',
  'Equipment Damage',
  'Service Interruption',
  'Safety Concern',
  'Maintenance',
  'Other',
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const REPORT_PRIORITIES = ['Low', 'Medium', 'High', 'Critical'] as const;
export type ReportPriority = (typeof REPORT_PRIORITIES)[number];

export const REPORT_STATUSES = [
  'Draft',
  'Submitted',
  'Assigned',
  'In Progress',
  'Resolved',
  'Rejected',
  'Reopened',
] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const SYNC_STATUSES = ['PENDING', 'SYNCING', 'SYNCED', 'FAILED'] as const;
export type SyncStatus = (typeof SYNC_STATUSES)[number];

export type ConnectivityState = 'online' | 'offline' | 'connecting' | 'server_unavailable';

export interface AccountStatusHistoryEntry {
  previousStatus: AccountStatus | null;
  newStatus: AccountStatus;
  changedBy?: string | { _id: string; fullName: string } | null;
  reason?: string;
  assignedCoordinator?: string | { _id: string; fullName: string } | null;
  changedAt: string;
}

export interface UserProfile {
  _id: string;
  fullName: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
  assignedCoordinator?: {
    _id: string;
    fullName: string;
    email?: string;
    role?: UserRole;
    accountStatus?: AccountStatus;
  } | string | null;
  approvedBy?: { _id: string; fullName: string } | string | null;
  approvalDate?: string | null;
  rejectedBy?: { _id: string; fullName: string } | string | null;
  rejectionDate?: string | null;
  rejectionReason?: string;
  mustChangePassword?: boolean;
  accountStatusHistory?: AccountStatusHistoryEntry[];
  lastLoginAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ApprovedCoordinatorOption {
  _id: string;
  fullName: string;
}

export interface StatusHistoryEntry {
  previousStatus: ReportStatus | null;
  newStatus: ReportStatus;
  changedBy: string | { _id: string; fullName: string };
  reason?: string;
  changedAt: string;
}

export interface ReportRecord {
  localId: string;
  serverId?: string;
  title: string;
  category: ReportCategory;
  description: string;
  location: string;
  priority: ReportPriority;
  status: ReportStatus;
  syncStatus: SyncStatus;
  photoDataUrl?: string;
  photoName?: string;
  reportedAt: string;
  createdById: string;
  createdByName: string;
  createdByEmail?: string;
  assignedToId?: string | null;
  assignedToName?: string | null;
  version: number;
  rejectionReason?: string;
  reopenReason?: string;
  correctionNote?: string;
  lastSyncedAt?: string;
  syncError?: string;
  conflictMessage?: string;
  retryCount?: number;
  statusHistory?: StatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface SyncQueueItem {
  id?: number;
  localId: string;
  operation: 'CREATE' | 'UPDATE' | 'SUBMIT' | 'RESUBMIT';
  status: 'PENDING' | 'SYNCING' | 'FAILED';
  retryCount: number;
  maxRetries: number;
  nextRetryAt: string;
  lastError?: string;
  permanentFailure?: boolean;
  baseVersion?: number;
  correctionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityRecord {
  activityId: string;
  reportId?: string | null;
  reportLocalId?: string | null;
  actorId: string;
  actorName?: string;
  actorRole: UserRole;
  action: string;
  description: string;
  metadata?: Record<string, unknown>;
  timestamp: string;
  isLocalOnly?: boolean;
}

export interface SyncLogEntry {
  _id: string;
  reportLocalId: string;
  reportId?: { _id: string; localId: string; category: string; status: string } | string | null;
  userId?: { _id: string; fullName: string; email: string } | string;
  operation: string;
  result: 'SUCCESS' | 'FAILED' | 'CONFLICT' | 'DUPLICATE_IDEMPOTENT';
  errorMessage?: string;
  attemptCount: number;
  timestamp: string;
}

export interface NotificationRecord {
  _id: string;
  recipientId: string;
  reportId?: string | null;
  actorId?: string | null;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  readAt?: string | null;
  createdAt: string;
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  message?: string;
  meta?: {
    total?: number;
    unreadCount?: number;
    page?: number;
    limit?: number;
    totalPages?: number;
    duplicate?: boolean;
  };
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}
