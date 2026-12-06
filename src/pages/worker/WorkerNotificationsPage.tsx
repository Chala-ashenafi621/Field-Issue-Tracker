import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Bell, CheckCheck, CheckCircle2, Clock } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { ActivityList, type ActivityRow } from '../../components/dashboard/ActivityList';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { activitiesApi, notificationsApi } from '../../services/api';
import type { NotificationRecord } from '../../types';
import { formatDateTime } from '../../utils/format';

export function WorkerNotificationsPage() {
  const { user } = useAuth();
  const { connectivity, pendingCount, failedCount } = useSync();
  const [serverItems, setServerItems] = useState<ActivityRow[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);

  const reports = useLiveQuery(
    () => (user ? db.reports.where('createdById').equals(user._id).toArray() : []),
    [user?._id],
    []
  );

  const loadNotifications = () => {
    if (connectivity !== 'online') return;
    notificationsApi
      .list({ limit: 30 })
      .then((res) => setNotifications(res.items))
      .catch(() => {});
    activitiesApi
      .list({ limit: 30 })
      .then((res) => setServerItems(res.items as ActivityRow[]))
      .catch(() => {});
  };

  useEffect(() => {
    loadNotifications();
  }, [connectivity]);

  const handleMarkRead = async (id: string) => {
    try {
      const updated = await notificationsApi.markRead(id);
      setNotifications((prev) => prev.map((n) => (n._id === id ? updated : n)));
    } catch {
      // Ignore transient network errors
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, isRead: true, readAt: new Date().toISOString() }))
      );
    } catch {
      // Ignore transient network errors
    }
  };

  const alerts = useMemo(() => {
    return reports.filter(
      (r) => r.status === 'Rejected' || r.conflictMessage || r.syncStatus === 'FAILED'
    );
  }, [reports]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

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
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              Server Notifications {unreadCount > 0 ? `(${unreadCount} unread)` : ''}
            </h2>
            {unreadCount > 0 && connectivity === 'online' && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Mark all read
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              {connectivity === 'online'
                ? 'No server workflow notifications yet.'
                : 'Connect to the backend to load server workflow notifications.'}
            </p>
          ) : (
            <div className="mt-3 divide-y divide-slate-200 dark:divide-slate-800">
              {notifications.map((n) => (
                <div
                  key={n._id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {n.title}
                      </span>
                      {!n.isRead && (
                        <span className="rounded-full bg-brand-100 px-2 py-0.5 text-[11px] font-semibold text-brand-700 dark:bg-brand-950 dark:text-blue-300">
                          New
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {formatDateTime(n.createdAt)}
                    </p>
                  </div>
                  {!n.isRead && connectivity === 'online' && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n._id)}
                      className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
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
