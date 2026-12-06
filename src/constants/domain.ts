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

export const SYNC_OPERATIONS = [
  'CREATE',
  'UPDATE',
  'SUBMIT',
  'RESUBMIT',
  'CONFLICT_CHECK',
] as const;
export type SyncOperation = (typeof SYNC_OPERATIONS)[number];

export const SYNC_RESULTS = [
  'SUCCESS',
  'FAILED',
  'CONFLICT',
  'DUPLICATE_IDEMPOTENT',
] as const;
export type SyncResult = (typeof SYNC_RESULTS)[number];

export const ASSIGNMENT_TYPES = ['REPORT_ASSIGNMENT', 'WORKER_COORDINATOR'] as const;
export type AssignmentType = (typeof ASSIGNMENT_TYPES)[number];

export const NOTIFICATION_TYPES = [
  'REPORT_ASSIGNED',
  'REPORT_IN_PROGRESS',
  'REPORT_RESOLVED',
  'REPORT_REJECTED',
  'REPORT_REOPENED',
  'SYNC_CONFLICT',
  'ACCOUNT_APPROVED',
  'ACCOUNT_REJECTED',
  'ACCOUNT_SUSPENDED',
  'WORKER_TRANSFERRED',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const ACTIVITY_ACTIONS = [
  'USER_REGISTERED',
  'USER_LOGGED_IN',
  'USER_LOGGED_OUT',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_APPROVED',
  'USER_REJECTED',
  'USER_SUSPENDED',
  'USER_REACTIVATED',
  'USER_ACTIVATED',
  'USER_DEACTIVATED',
  'USER_ROLE_CHANGED',
  'WORKER_ASSIGNED_TO_COORDINATOR',
  'WORKER_TRANSFERRED',
  'PASSWORD_RESET_REQUESTED',
  'PASSWORD_RESET_COMPLETED',
  'PASSWORD_CHANGED',
  'INITIAL_ADMIN_BOOTSTRAPPED',
  'REPORT_CREATED',
  'REPORT_EDITED',
  'REPORT_SUBMITTED',
  'REPORT_RESUBMITTED',
  'REPORT_ASSIGNED',
  'REPORT_STATUS_CHANGED',
  'REPORT_REJECTED',
  'REPORT_RESOLVED',
  'REPORT_REOPENED',
  'REPORT_DELETED',
  'SYNC_STARTED',
  'SYNC_COMPLETED',
  'SYNC_FAILED',
  'SYNC_CONFLICT',
] as const;
export type ActivityAction = (typeof ACTIVITY_ACTIONS)[number];

export const ALLOWED_STATUS_TRANSITIONS: Record<ReportStatus, readonly ReportStatus[]> = {
  Draft: ['Submitted'],
  Submitted: ['Assigned', 'Rejected'],
  Assigned: ['In Progress', 'Rejected'],
  'In Progress': ['Resolved'],
  Resolved: ['Reopened'],
  Rejected: ['Submitted'],
  Reopened: ['Assigned', 'In Progress'],
};

export function isValidStatusTransition(from: ReportStatus, to: ReportStatus): boolean {
  return ALLOWED_STATUS_TRANSITIONS[from]?.includes(to) ?? false;
}
