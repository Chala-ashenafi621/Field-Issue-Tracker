import type { ReportPriority, ReportStatus, SyncStatus, UserRole } from '../../types';

const STATUS_STYLES: Record<ReportStatus, string> = {
  Draft: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  Submitted: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  Assigned: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  'In Progress': 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  Resolved: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  Rejected: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
  Reopened: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
};

const PRIORITY_STYLES: Record<ReportPriority, string> = {
  Low: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  Medium: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  High: 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300',
  Critical: 'bg-rose-100 text-rose-800 dark:bg-rose-950/80 dark:text-rose-300 font-semibold',
};

const SYNC_STYLES: Record<SyncStatus, string> = {
  PENDING: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  SYNCING: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  SYNCED: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  FAILED: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300',
};

const ROLE_LABELS: Record<UserRole, string> = {
  FIELD_WORKER: 'Field Worker',
  COORDINATOR: 'Coordinator',
  ADMIN: 'Administrator',
};

export function StatusBadge({ status }: { status: ReportStatus }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[status]}`}
    >
      {status}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: ReportPriority }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${PRIORITY_STYLES[priority]}`}
    >
      {priority}
    </span>
  );
}

export function SyncBadge({ syncStatus }: { syncStatus: SyncStatus }) {
  const labels: Record<SyncStatus, string> = {
    PENDING: 'Pending Sync',
    SYNCING: 'Syncing...',
    SYNCED: 'Synced',
    FAILED: 'Sync Failed',
  };
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${SYNC_STYLES[syncStatus]}`}
    >
      {labels[syncStatus]}
    </span>
  );
}

export function RoleBadge({ role }: { role: UserRole }) {
  const styles: Record<UserRole, string> = {
    FIELD_WORKER: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
    COORDINATOR: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
    ADMIN: 'bg-navy-900 text-white dark:bg-slate-700 dark:text-slate-100',
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${styles[role]}`}>
      {ROLE_LABELS[role]}
    </span>
  );
}
