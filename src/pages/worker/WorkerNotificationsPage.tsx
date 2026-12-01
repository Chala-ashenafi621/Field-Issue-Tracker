import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Bell, CheckCircle2, Clock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ActivityList, type ActivityRow } from '../../components/dashboard/ActivityList';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { activitiesApi } from '../../services/api';

export function WorkerNotificationsPage() {
  const { user } = useAuth();
  const { connectivity, pendingCount, failedCount } = useSync();
  const [serverItems, setServerItems] = useState<ActivityRow[]>([]);

  const reports = useLiveQuery(
    () => (user ? db.reports.where('createdById').equals(user._id).toArray() : []),
    [user?._id],
    []
  );

  useEffect(() => {
    if (connectivity !== 'online') return;
    activitiesApi
      .list({ limit: 30 })
      .then((res) => setServerItems(res.items as ActivityRow[]))
      .catch(() => {});
  }, [connectivity]);

  const alerts = useMemo(() => {
    return reports.filter(
      (r) => r.status === 'Rejected' || r.conflictMessage || r.syncStatus === 'FAILED'
    );
  }, [reports]);

  return (
    <DashboardLayout title="Notifications & Activity">
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Clock className="h-4 w-4" />
              Pending Synchronization
            </div>
            <p className="mt-2 text-2xl font-bold">{pendingCount}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
              <AlertTriangle className="h-4 w-4" />
              Attention / Rejected / Failed
            </div>
            <p className="mt-2 text-2xl font-bold">{failedCount + alerts.length}</p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4" />
              Connectivity State
            </div>
            <p className="mt-2 text-lg font-bold capitalize">{connectivity.replace('_', ' ')}</p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Actionable Report Alerts
          </h2>
          {alerts.length === 0 ? (
            <div className="mt-3">
              <EmptyState
                icon={Bell}
                title="All caught up"
                description="Rejected reports, sync failures, and conflict resolutions appear here."
              />
            </div>
          ) : (
            <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
              {alerts.map((r) => (
                <div key={r.localId} className="py-3 text-sm">
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {r.title || r.category} ({r.status})
                  </p>
                  {r.rejectionReason && (
                    <p className="text-xs text-rose-600">Rejected: {r.rejectionReason}</p>
                  )}
                  {r.conflictMessage && (
                    <p className="text-xs text-amber-700">Conflict: {r.conflictMessage}</p>
                  )}
                  {r.syncError && <p className="text-xs text-rose-600">Sync Error: {r.syncError}</p>}
                </div>
              ))}
            </div>
          )}
        </div>

        <div>
          <h2 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
            Recent Account & Report Activity
          </h2>
          <ActivityList items={serverItems} />
        </div>
      </div>
    </DashboardLayout>
  );
}
