import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Database,
  FileText,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ActivityList, type ActivityRow } from '../../components/dashboard/ActivityList';
import { StatCard } from '../../components/ui/StatCard';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { dashboardApi } from '../../services/api';
import type { SyncLogEntry } from '../../types';
import { formatDateTime } from '../../utils/format';

export function AdminDashboardPage() {
  const { connectivity, pendingCount } = useSync();
  const [data, setData] = useState<{
    stats: Record<string, string | number>;
    statusBreakdown: Array<{ status: string; count: number }>;
    recentActivities: ActivityRow[];
    recentSyncLogs: SyncLogEntry[];
  } | null>(null);

  const cachedReports = useLiveQuery(() => db.reports.toArray(), [], []);

  useEffect(() => {
    if (connectivity !== 'online') return;
    dashboardApi
      .getAdmin()
      .then((res) => {
        setData({
          stats: (res.stats as Record<string, string | number>) || {},
          statusBreakdown: (res.statusBreakdown as Array<{ status: string; count: number }>) || [],
          recentActivities: (res.recentActivities as ActivityRow[]) || [],
          recentSyncLogs: (res.recentSyncLogs as SyncLogEntry[]) || [],
        });
      })
      .catch(() => {});
  }, [connectivity]);

  const stats = data?.stats;

  return (
    <DashboardLayout title="Administrator System Overview">
      <div className="space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Platform Governance & Telemetry
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Data status:{' '}
            {data && connectivity === 'online'
              ? 'Live MongoDB Server Metrics'
              : 'Offline Cached Fallback (connect to backend for full system telemetry)'}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard label="Total Users" value={stats?.totalUsers ?? '—'} icon={Users} tone="navy" />
          <StatCard
            label="Field Workers"
            value={stats?.fieldWorkers ?? '—'}
            icon={HardDrive}
            tone="blue"
          />
          <StatCard
            label="Coordinators"
            value={stats?.coordinators ?? '—'}
            icon={ShieldCheck}
            tone="blue"
          />
          <StatCard
            label="Active Users"
            value={stats?.activeUsers ?? '—'}
            icon={UserCheck}
            tone="green"
          />
          <StatCard
            label="Inactive Users"
            value={stats?.inactiveUsers ?? '—'}
            icon={UserX}
            tone="red"
          />
          <StatCard
            label="Total Reports"
            value={stats?.totalReports ?? cachedReports.length}
            icon={FileText}
            tone="navy"
          />
          <StatCard
            label="Synced Reports"
            value={stats?.synchronizedReports ?? '—'}
            icon={CheckCircle2}
            tone="green"
          />
          <StatCard label="Local Pending" value={pendingCount} icon={RefreshCw} tone="orange" />
          <StatCard
            label="Failed Sync Logs"
            value={stats?.failedSyncCount ?? '—'}
            icon={AlertCircle}
            tone="red"
          />
          <StatCard
            label="Database Status"
            value={String(stats?.databaseStatus ?? (connectivity === 'online' ? 'connected' : 'unreachable'))}
            icon={Database}
            tone={stats?.databaseStatus === 'connected' ? 'green' : 'orange'}
          />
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
            Recent System Activity
          </h3>
          <ActivityList items={data?.recentActivities || []} />
        </div>
      </div>
    </DashboardLayout>
  );
}
