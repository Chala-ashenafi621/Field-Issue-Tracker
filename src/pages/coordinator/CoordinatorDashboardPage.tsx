import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Flame,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ActivityList, type ActivityRow } from '../../components/dashboard/ActivityList';
import { ReportDetailModal } from '../../components/reports/ReportDetailModal';
import { PriorityBadge, StatusBadge } from '../../components/ui/Badge';
import { StatCard } from '../../components/ui/StatCard';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { mergeServerReports } from '../../database/reportStore';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { dashboardApi, normalizeServerReport, type RawServerReport } from '../../services/api';
import { REPORT_CATEGORIES, REPORT_PRIORITIES, type ReportRecord } from '../../types';

export function CoordinatorDashboardPage() {
  const { connectivity, lastSyncAt } = useSync();
  const [selectedReport, setSelectedReport] = useState<ReportRecord | null>(null);
  const [remoteData, setRemoteData] = useState<{
    stats: Record<string, number>;
    latestSubmissions: ReportRecord[];
    attentionReports: ReportRecord[];
    categoryBreakdown: Array<{ category: string; count: number }>;
    priorityBreakdown: Array<{ priority: string; count: number }>;
    recentActivities: ActivityRow[];
  } | null>(null);

  const cachedReports = useLiveQuery(
    () => db.reports.filter((r) => r.status !== 'Draft').toArray(),
    [],
    []
  );

  const loadDashboard = () => {
    if (connectivity !== 'online') return;
    dashboardApi
      .getCoordinator()
      .then((data) => {
        const latest = ((data.latestSubmissions as RawServerReport[]) || []).map(
          normalizeServerReport
        );
        const attention = ((data.attentionReports as RawServerReport[]) || []).map(
          normalizeServerReport
        );
        mergeServerReports([...latest, ...attention]).catch(() => {});
        setRemoteData({
          stats: (data.stats as Record<string, number>) || {},
          latestSubmissions: latest,
          attentionReports: attention,
          categoryBreakdown:
            (data.categoryBreakdown as Array<{ category: string; count: number }>) || [],
          priorityBreakdown:
            (data.priorityBreakdown as Array<{ priority: string; count: number }>) || [],
          recentActivities: (data.recentActivities as ActivityRow[]) || [],
        });
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadDashboard();
  }, [connectivity, lastSyncAt]);

  const fallbackStats = useMemo(
    () => ({
      totalReports: cachedReports.length,
      awaitingReview: cachedReports.filter((r) => r.status === 'Submitted').length,
      assigned: cachedReports.filter((r) => r.status === 'Assigned').length,
      inProgress: cachedReports.filter((r) => r.status === 'In Progress').length,
      resolved: cachedReports.filter((r) => r.status === 'Resolved').length,
      rejected: cachedReports.filter((r) => r.status === 'Rejected').length,
      criticalPriority: cachedReports.filter(
        (r) => r.priority === 'Critical' && !['Resolved', 'Rejected'].includes(r.status)
      ).length,
    }),
    [cachedReports]
  );

  const stats = remoteData ? remoteData.stats : fallbackStats;
  const isLive = Boolean(remoteData && connectivity === 'online');

  const categoryData =
    remoteData?.categoryBreakdown ||
    REPORT_CATEGORIES.map((c) => ({
      category: c,
      count: cachedReports.filter((r) => r.category === c).length,
    }));

  const priorityData =
    remoteData?.priorityBreakdown ||
    REPORT_PRIORITIES.map((p) => ({
      priority: p,
      count: cachedReports.filter((r) => r.priority === p).length,
    }));

  const latestSubmissions =
    remoteData?.latestSubmissions ||
    cachedReports.filter((r) => r.status === 'Submitted').slice(0, 6);

  const attentionReports =
    remoteData?.attentionReports ||
    cachedReports
      .filter((r) => ['Critical', 'High'].includes(r.priority) && r.status !== 'Resolved')
      .slice(0, 6);

  return (
    <DashboardLayout title="Coordinator Operations Overview">
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Infrastructure Dispatch & Review Queue
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Source: {isLive ? 'Live MongoDB Server' : 'Cached Read-Only Offline Snapshot'}
            </p>
          </div>
          <Link
            to="/coordinator/pending"
            className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
          >
            Review Pending Submissions ({stats.awaitingReview ?? 0})
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total Reports" value={stats.totalReports ?? 0} icon={FileText} tone="navy" />
          <StatCard label="Awaiting Review" value={stats.awaitingReview ?? 0} icon={Clock} tone="blue" />
          <StatCard label="Assigned" value={stats.assigned ?? 0} icon={UserCheck} tone="blue" />
          <StatCard label="In Progress" value={stats.inProgress ?? 0} icon={AlertTriangle} tone="orange" />
          <StatCard label="Resolved" value={stats.resolved ?? 0} icon={CheckCircle2} tone="green" />
          <StatCard label="Rejected" value={stats.rejected ?? 0} icon={XCircle} tone="red" />
          <StatCard label="Critical Priority" value={stats.criticalPriority ?? 0} icon={Flame} tone="red" />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
              Reports by Category
            </h3>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={categoryData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#1D4ED8" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
              Reports by Priority
            </h3>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0B192C" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
              Latest Submissions
            </h3>
            {latestSubmissions.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No pending submissions.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {latestSubmissions.map((r) => (
                  <button
                    key={r.localId}
                    type="button"
                    onClick={() => setSelectedReport(r)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{r.category} — {r.location}</p>
                      <p className="truncate text-xs text-slate-500">{r.createdByName}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <PriorityBadge priority={r.priority} />
                      <StatusBadge status={r.status} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
              Reports Requiring Attention (High / Critical)
            </h3>
            {attentionReports.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">No urgent open reports.</p>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {attentionReports.map((r) => (
                  <button
                    key={r.localId}
                    type="button"
                    onClick={() => setSelectedReport(r)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{r.category} — {r.location}</p>
                      <p className="truncate text-xs text-slate-500">{r.description}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <PriorityBadge priority={r.priority} />
                      <StatusBadge status={r.status} />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div>
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
            Recent System Activities
          </h3>
          <ActivityList items={remoteData?.recentActivities || []} />
        </div>
      </div>

      <ReportDetailModal
        report={selectedReport}
        onClose={() => setSelectedReport(null)}
        onUpdated={loadDashboard}
      />
    </DashboardLayout>
  );
}
