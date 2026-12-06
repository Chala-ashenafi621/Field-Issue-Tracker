import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Clock,
  Database,
  FileText,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ActivityList, type ActivityRow } from '../../components/dashboard/ActivityList';
import { AccountStatusBadge, RoleBadge } from '../../components/ui/Badge';
import { DashboardSkeleton } from '../../components/ui/Skeleton';
import { StatCard } from '../../components/ui/StatCard';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { dashboardApi, getApiErrorMessage, usersApi } from '../../services/api';
import type { SyncLogEntry, UserProfile } from '../../types';
import { formatDateTime } from '../../utils/format';

export function AdminDashboardPage() {
  const { connectivity, pendingCount } = useSync();
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [data, setData] = useState<{
    stats: Record<string, string | number>;
    pendingApprovals: UserProfile[];
    statusBreakdown: Array<{ status: string; count: number }>;
    recentActivities: ActivityRow[];
    recentSyncLogs: SyncLogEntry[];
  } | null>(null);

  const cachedReports = useLiveQuery(() => db.reports.toArray(), [], []);

  const loadAdminData = () => {
    if (connectivity !== 'online') {
      setLoading(false);
      return;
    }
    dashboardApi
      .getAdmin()
      .then((res) => {
        setData({
          stats: (res.stats as Record<string, string | number>) || {},
          pendingApprovals: (res.pendingApprovals as UserProfile[]) || [],
          statusBreakdown: (res.statusBreakdown as Array<{ status: string; count: number }>) || [],
          recentActivities: (res.recentActivities as ActivityRow[]) || [],
          recentSyncLogs: (res.recentSyncLogs as SyncLogEntry[]) || [],
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadAdminData();
  }, [connectivity]);

  const handleQuickApprove = async (target: UserProfile) => {
    setActionMsg(null);
    try {
      await usersApi.updateStatus(target._id, 'APPROVED', 'Approved from Administrator Overview');
      setActionMsg(`Approved ${target.fullName} (${target.role}).`);
      loadAdminData();
    } catch (err) {
      setActionMsg(getApiErrorMessage(err, 'Approval failed'));
    }
  };

  const stats = data?.stats;

  return (
    <DashboardLayout title="Administrator System Overview">
      {loading && connectivity === 'online' && !data ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Platform Governance & Approval Hierarchy
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Data status:{' '}
                {data && connectivity === 'online'
                  ? 'Live PostgreSQL Server Metrics'
                  : 'Offline Cached Fallback (connect to backend for full system telemetry)'}
              </p>
            </div>
            <Link
              to="/admin/users"
              className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
            >
              Manage Coordinators & Workers
            </Link>
          </div>

          {actionMsg && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-300">
              {actionMsg}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard
              label="Total Coordinators"
              value={stats?.totalCoordinators ?? '—'}
              icon={ShieldCheck}
              tone="navy"
            />
            <StatCard
              label="Pending Coord Approvals"
              value={stats?.pendingCoordinators ?? '—'}
              icon={Clock}
              tone="orange"
            />
            <StatCard
              label="Approved Coordinators"
              value={stats?.approvedCoordinators ?? '—'}
              icon={UserCheck}
              tone="green"
            />
            <StatCard
              label="Total Workers"
              value={stats?.totalWorkers ?? '—'}
              icon={Users}
              tone="blue"
            />
            <StatCard
              label="Pending Worker Approvals"
              value={stats?.pendingWorkers ?? '—'}
              icon={Clock}
              tone="orange"
            />
            <StatCard
              label="Approved Workers"
              value={stats?.approvedWorkers ?? '—'}
              icon={HardDrive}
              tone="green"
            />
            <StatCard
              label="Total Reports"
              value={stats?.totalReports ?? cachedReports.length}
              icon={FileText}
              tone="navy"
            />
            <StatCard
              label="Pending Sync"
              value={pendingCount}
              icon={RefreshCw}
              tone="orange"
            />
            <StatCard
              label="Failed Sync Logs"
              value={stats?.failedSyncCount ?? '—'}
              icon={AlertCircle}
              tone="red"
            />
            <StatCard
              label="Database Status"
              value={String(
                stats?.databaseStatus ?? (connectivity === 'online' ? 'connected' : 'unreachable')
              )}
              icon={Database}
              tone={stats?.databaseStatus === 'connected' ? 'green' : 'orange'}
            />
          </div>

          {/* Pending Approvals Queue */}
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Pending Account Approvals ({data?.pendingApprovals.length ?? 0})
              </h3>
              <Link
                to="/admin/users"
                className="text-xs font-medium text-brand-600 hover:underline dark:text-blue-400"
              >
                Open full user queue
              </Link>
            </div>
            {!data || data.pendingApprovals.length === 0 ? (
              <p className="py-4 text-center text-sm text-slate-500">
                No accounts currently awaiting approval.
              </p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.pendingApprovals.map((pending) => {
                  const coordName =
                    pending.assignedCoordinator && typeof pending.assignedCoordinator === 'object'
                      ? pending.assignedCoordinator.fullName
                      : null;
                  return (
                    <div
                      key={pending._id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3"
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-medium text-slate-900 dark:text-white">
                            {pending.fullName}
                          </span>
                          <RoleBadge role={pending.role} />
                          <AccountStatusBadge status={pending.accountStatus} />
                        </div>
                        <p className="text-xs text-slate-500">
                          {pending.email}
                          {coordName ? ` • Assigned Coordinator: ${coordName}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleQuickApprove(pending)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Approve
                        </button>
                        <Link
                          to="/admin/users"
                          className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                        >
                          Review
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
                Reports by Workflow Status
              </h3>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data?.statusBreakdown || []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="status" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#2563EB" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
                Recent Synchronization Events
              </h3>
              {(data?.recentSyncLogs || []).length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-500">
                  No recent server sync logs available.
                </p>
              ) : (
                <div className="divide-y divide-slate-200 text-xs dark:divide-slate-800">
                  {data?.recentSyncLogs.map((log) => (
                    <div key={log._id} className="flex items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate font-mono font-medium">{log.reportLocalId}</p>
                        <p className="text-slate-500">
                          {log.operation} • Attempt #{log.attemptCount}
                        </p>
                      </div>
                      <div className="text-right">
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            log.result === 'SUCCESS'
                              ? 'bg-emerald-50 text-emerald-700'
                              : log.result === 'FAILED'
                                ? 'bg-rose-50 text-rose-700'
                                : 'bg-amber-50 text-amber-700'
                          }`}
                        >
                          {log.result}
                        </span>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {formatDateTime(log.timestamp)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div>
            <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Activity className="h-4 w-4 text-brand-600" />
              Recent System & Approval Activity
            </h3>
            <ActivityList items={data?.recentActivities || []} />
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
