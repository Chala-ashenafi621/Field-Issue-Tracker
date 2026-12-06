import { useLiveQuery } from 'dexie-react-hooks';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  UserCheck,
  Users,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ActivityList, type ActivityRow } from '../../components/dashboard/ActivityList';
import { ReportDetailModal } from '../../components/reports/ReportDetailModal';
import { AccountStatusBadge, PriorityBadge, StatusBadge } from '../../components/ui/Badge';
import { DashboardSkeleton } from '../../components/ui/Skeleton';
import { StatCard } from '../../components/ui/StatCard';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { mergeServerReports } from '../../database/reportStore';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import {
  dashboardApi,
  getApiErrorMessage,
  normalizeServerReport,
  usersApi,
  type RawServerReport,
} from '../../services/api';
import { REPORT_CATEGORIES, REPORT_PRIORITIES, type ReportRecord, type UserProfile } from '../../types';

export function CoordinatorDashboardPage() {
  const { connectivity, lastSyncAt } = useSync();
  const [selectedReport, setSelectedReport] = useState<ReportRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [remoteData, setRemoteData] = useState<{
    stats: Record<string, number>;
    pendingWorkersList: UserProfile[];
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
    if (connectivity !== 'online') {
      setLoading(false);
      return;
    }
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
          pendingWorkersList: (data.pendingWorkersList as UserProfile[]) || [],
          latestSubmissions: latest,
          attentionReports: attention,
          categoryBreakdown:
            (data.categoryBreakdown as Array<{ category: string; count: number }>) || [],
          priorityBreakdown:
            (data.priorityBreakdown as Array<{ priority: string; count: number }>) || [],
          recentActivities: (data.recentActivities as ActivityRow[]) || [],
        });
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDashboard();
  }, [connectivity, lastSyncAt]);

  const handleQuickApproveWorker = async (worker: UserProfile) => {
    setActionMsg(null);
    try {
      await usersApi.updateStatus(worker._id, 'APPROVED', 'Approved by team Coordinator');
      setActionMsg(`Approved worker ${worker.fullName}.`);
      loadDashboard();
    } catch (err) {
      setActionMsg(getApiErrorMessage(err, 'Unable to approve worker'));
    }
  };

  const fallbackStats = useMemo(
    () => ({
      totalTeamWorkers: 0,
      pendingWorkerApprovals: 0,
      approvedWorkers: 0,
      totalReports: cachedReports.length,
      awaitingReview: cachedReports.filter((r) => r.status === 'Submitted').length,
      inProgress: cachedReports.filter(
        (r) => r.status === 'In Progress' || r.status === 'Assigned'
      ).length,
      resolved: cachedReports.filter((r) => r.status === 'Resolved').length,
      failedSyncCount: 0,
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
      {loading && connectivity === 'online' && !remoteData ? (
        <DashboardSkeleton />
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div>
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                Team Management & Infrastructure Dispatch
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Source: {isLive ? 'Live PostgreSQL Team Scope' : 'Cached Read-Only Offline Snapshot'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to="/coordinator/team"
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Team Workers ({stats.totalTeamWorkers ?? 0})
              </Link>
              <Link
                to="/coordinator/pending"
                className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                Pending Review ({stats.awaitingReview ?? 0})
              </Link>
            </div>
          </div>

          {actionMsg && (
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-300">
              {actionMsg}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label="Total Team Workers"
              value={stats.totalTeamWorkers ?? 0}
              icon={Users}
              tone="navy"
            />
            <StatCard
              label="Pending Worker Approvals"
              value={stats.pendingWorkerApprovals ?? 0}
              icon={Clock}
              tone="orange"
            />
            <StatCard
              label="Approved Workers"
              value={stats.approvedWorkers ?? 0}
              icon={UserCheck}
              tone="green"
            />
            <StatCard
              label="Total Team Reports"
              value={stats.totalReports ?? 0}
              icon={FileText}
              tone="blue"
            />
            <StatCard
              label="Reports Awaiting Review"
              value={stats.awaitingReview ?? 0}
              icon={Clock}
              tone="blue"
            />
            <StatCard
              label="Reports In Progress"
              value={stats.inProgress ?? 0}
              icon={AlertTriangle}
              tone="orange"
            />
            <StatCard
              label="Resolved Reports"
              value={stats.resolved ?? 0}
              icon={CheckCircle2}
              tone="green"
            />
            <StatCard
              label="Failed Synchronizations"
              value={stats.failedSyncCount ?? 0}
              icon={AlertCircle}
              tone="red"
            />
          </div>

          {/* Pending Worker Approvals for this Coordinator */}
          {remoteData && remoteData.pendingWorkersList.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-5 shadow-sm dark:border-amber-900/40 dark:bg-amber-950/20">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Pending Worker Approvals on Your Team ({remoteData.pendingWorkersList.length})
                </h3>
                <Link
                  to="/coordinator/team"
                  className="text-xs font-medium text-brand-600 hover:underline dark:text-blue-400"
                >
                  Manage full team
                </Link>
              </div>
              <div className="divide-y divide-amber-200/70 dark:divide-amber-900/40">
                {remoteData.pendingWorkersList.map((worker) => (
                  <div
                    key={worker._id}
                    className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">{worker.fullName}</span>
                        <AccountStatusBadge status={worker.accountStatus} />
                      </div>
                      <p className="text-xs text-slate-500">{worker.email}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleQuickApproveWorker(worker)}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        Approve Worker
                      </button>
                      <Link
                        to="/coordinator/team"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        Review
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
                Team Reports by Category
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
                Team Reports by Priority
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
                Latest Team Submissions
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
                        <p className="truncate text-sm font-medium">
                          {r.category} — {r.location}
                        </p>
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
                        <p className="truncate text-sm font-medium">
                          {r.category} — {r.location}
                        </p>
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
              Recent Team Activities
            </h3>
            <ActivityList items={remoteData?.recentActivities || []} />
          </div>
        </div>
      )}

      <ReportDetailModal
        report={selectedReport}
        onClose={() => setSelectedReport(null)}
        onUpdated={loadDashboard}
      />
    </DashboardLayout>
  );
}
