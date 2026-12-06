import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileEdit,
  FilePlus2,
  FileText,
  RefreshCw,
  Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ActivityList, type ActivityRow } from '../../components/dashboard/ActivityList';
import { ReportDetailModal } from '../../components/reports/ReportDetailModal';
import { PriorityBadge, StatusBadge, SyncBadge } from '../../components/ui/Badge';
import { StatCard } from '../../components/ui/StatCard';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { dashboardApi } from '../../services/api';
import { REPORT_PRIORITIES, type ReportRecord } from '../../types';
import { formatRelativeTime } from '../../utils/format';

export function WorkerDashboardPage() {
  const { user } = useAuth();
  const { connectivity, lastSyncAt, pendingCount, failedCount, triggerSync, isSyncing } = useSync();
  const [selectedReport, setSelectedReport] = useState<ReportRecord | null>(null);
  const [serverActivities, setServerActivities] = useState<ActivityRow[]>([]);
  const [dataSource, setDataSource] = useState<'live' | 'cached'>('cached');

  const localReports = useLiveQuery(
    () => (user ? db.reports.where('createdById').equals(user._id).toArray() : []),
    [user?._id],
    []
  );
  const localActivities = useLiveQuery(
    () =>
      user
        ? db.activities.where('actorId').equals(user._id).reverse().sortBy('timestamp')
        : [],
    [user?._id],
    []
  );

  const loadRemote = () => {
    if (connectivity !== 'online') {
      setDataSource('cached');
      return;
    }
    dashboardApi
      .getWorker()
      .then((data) => {
        setDataSource('live');
        if (Array.isArray(data.recentActivities)) {
          setServerActivities(data.recentActivities as ActivityRow[]);
        }
      })
      .catch(() => setDataSource('cached'));
  };

  useEffect(() => {
    loadRemote();
  }, [connectivity, lastSyncAt]);

  const stats = useMemo(() => {
    return {
      total: localReports.length,
      drafts: localReports.filter((r) => r.status === 'Draft').length,
      submitted: localReports.filter((r) => r.status === 'Submitted').length,
      inProgress: localReports.filter(
        (r) => r.status === 'Assigned' || r.status === 'In Progress'
      ).length,
      resolved: localReports.filter((r) => r.status === 'Resolved').length,
      pendingSync: pendingCount,
      failedSync: failedCount,
    };
  }, [localReports, pendingCount, failedCount]);

  const priorityData = useMemo(
    () =>
      REPORT_PRIORITIES.map((p) => ({
        priority: p,
        count: localReports.filter((r) => r.priority === p).length,
      })),
    [localReports]
  );

  const recentReports = useMemo(
    () =>
      [...localReports]
        .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, 5),
    [localReports]
  );

  const combinedActivities = useMemo(() => {
    const locals: ActivityRow[] = localActivities
      .filter((a) => a.isLocalOnly)
      .slice(0, 5)
      .map((a) => ({
        activityId: a.activityId,
        action: a.action,
        description: a.description,
        actorName: a.actorName,
        actorRole: a.actorRole,
        timestamp: a.timestamp,
        isLocalOnly: true,
      }));
    return [...locals, ...serverActivities].slice(0, 8);
  }, [localActivities, serverActivities]);

  return (
    <DashboardLayout title="Field Worker Overview">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              Welcome back, {user?.fullName}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Data view:{' '}
              <span className="font-medium text-slate-700 dark:text-slate-200">
                {dataSource === 'live'
                  ? 'Live PostgreSQL + Local IndexedDB'
                  : 'Cached Local IndexedDB (Offline-ready)'}
              </span>{' '}
              • Last sync: {formatRelativeTime(lastSyncAt)}
              {user?.assignedCoordinator && typeof user.assignedCoordinator === 'object'
                ? ` • Coordinator: ${user.assignedCoordinator.fullName}`
                : ''}
            </p>
          </div>
          <Link
            to="/worker/create"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700"
          >
            <FilePlus2 className="h-4 w-4" />
            Create New Report
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total My Reports" value={stats.total} icon={FileText} tone="navy" />
          <StatCard label="Draft Reports" value={stats.drafts} icon={FileEdit} tone="blue" />
          <StatCard label="Submitted" value={stats.submitted} icon={Clock} tone="blue" />
          <StatCard label="In Progress" value={stats.inProgress} icon={Wrench} tone="orange" />
          <StatCard label="Resolved" value={stats.resolved} icon={CheckCircle2} tone="green" />
          <StatCard
            label="Pending Sync"
            value={stats.pendingSync}
            icon={RefreshCw}
            tone="orange"
          />
          <StatCard label="Failed Sync" value={stats.failedSync} icon={AlertCircle} tone="red" />
        </div>

        <div className="grid gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recent Reports
              </h3>
              <Link
                to="/worker/reports"
                className="text-xs font-medium text-brand-600 hover:underline dark:text-blue-400"
              >
                View all
              </Link>
            </div>
            {recentReports.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-500">
                No reports created yet. Create a report online or offline to get started.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {recentReports.map((r) => (
                  <button
                    key={r.localId}
                    type="button"
                    onClick={() => setSelectedReport(r)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-900 dark:text-white">
                        {r.category} — {r.location}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {r.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <PriorityBadge priority={r.priority} />
                      <StatusBadge status={r.status} />
                      <SyncBadge syncStatus={r.syncStatus} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
              Priority Distribution
            </h3>
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563EB" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
              <span className="text-slate-500">Queue: {pendingCount} pending</span>
              <button
                type="button"
                disabled={connectivity !== 'online' || isSyncing}
                onClick={() => triggerSync()}
                className="font-semibold text-brand-600 hover:underline disabled:opacity-40"
              >
                {isSyncing ? 'Syncing...' : 'Sync now'}
              </button>
            </div>
          </div>
        </div>

        <div>
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Recent Activity
            </h3>
            <Link
              to="/worker/activities"
              className="text-xs font-medium text-brand-600 hover:underline dark:text-blue-400"
            >
              Full history
            </Link>
          </div>
          <ActivityList items={combinedActivities} />
        </div>
      </div>

      <ReportDetailModal
        report={selectedReport}
        onClose={() => setSelectedReport(null)}
        onUpdated={loadRemote}
      />
    </DashboardLayout>
  );
}
