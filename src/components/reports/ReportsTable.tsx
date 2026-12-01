import { ArrowUpDown, ChevronLeft, ChevronRight, Eye, FileText, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  REPORT_CATEGORIES,
  REPORT_PRIORITIES,
  REPORT_STATUSES,
  SYNC_STATUSES,
  type ReportCategory,
  type ReportPriority,
  type ReportRecord,
  type ReportStatus,
  type SyncStatus,
} from '../../types';
import { formatDateTime } from '../../utils/format';
import { PriorityBadge, StatusBadge, SyncBadge } from '../ui/Badge';
import { EmptyState } from '../ui/EmptyState';

interface ReportsTableProps {
  reports: ReportRecord[];
  onSelectReport: (report: ReportRecord) => void;
  initialStatusFilter?: ReportStatus | 'ALL';
  hideStatusFilter?: boolean;
  showCreatorColumn?: boolean;
  pageSize?: number;
}

export function ReportsTable({
  reports,
  onSelectReport,
  initialStatusFilter = 'ALL',
  hideStatusFilter = false,
  showCreatorColumn = true,
  pageSize = 10,
}: ReportsTableProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ReportCategory | 'ALL'>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<ReportPriority | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<ReportStatus | 'ALL'>(initialStatusFilter);
  const [syncFilter, setSyncFilter] = useState<SyncStatus | 'ALL'>('ALL');
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports
      .filter((r) => {
        if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
        if (priorityFilter !== 'ALL' && r.priority !== priorityFilter) return false;
        if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
        if (syncFilter !== 'ALL' && r.syncStatus !== syncFilter) return false;
        if (q) {
          const hay = `${r.title} ${r.description} ${r.location} ${r.category} ${r.localId} ${r.createdByName}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const diff = new Date(a.reportedAt).getTime() - new Date(b.reportedAt).getTime();
        return sortOrder === 'asc' ? diff : -diff;
      });
  }, [reports, search, categoryFilter, priorityFilter, statusFilter, syncFilter, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageItems = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search description, location, UUID..."
            aria-label="Search reports"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value as ReportCategory | 'ALL');
            setPage(1);
          }}
          aria-label="Filter by category"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        >
          <option value="ALL">All Categories</option>
          {REPORT_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value as ReportPriority | 'ALL');
            setPage(1);
          }}
          aria-label="Filter by priority"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        >
          <option value="ALL">All Priorities</option>
          {REPORT_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        {!hideStatusFilter && (
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as ReportStatus | 'ALL');
              setPage(1);
            }}
            aria-label="Filter by status"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          >
            <option value="ALL">All Statuses</option>
            {REPORT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        )}

        <select
          value={syncFilter}
          onChange={(e) => {
            setSyncFilter(e.target.value as SyncStatus | 'ALL');
            setPage(1);
          }}
          aria-label="Filter by sync state"
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
        >
          <option value="ALL">All Sync States</option>
          {SYNC_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setSortOrder((s) => (s === 'desc' ? 'asc' : 'desc'))}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <ArrowUpDown className="h-4 w-4" />
          {sortOrder === 'desc' ? 'Newest' : 'Oldest'}
        </button>
      </div>

      {pageItems.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No matching reports"
          description="Try adjusting your search or filter criteria, or create a new report."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Report</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Sync</th>
                  {showCreatorColumn && <th className="px-4 py-3">Reporter</th>}
                  <th className="px-4 py-3">Coordinator</th>
                  <th className="px-4 py-3">Reported</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {pageItems.map((report) => (
                  <tr
                    key={report.localId}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">
                        {report.title || report.category}
                      </p>
                      <p className="text-xs font-medium text-brand-600 dark:text-blue-400">
                        {report.category}
                      </p>
                      <p className="max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                        {report.description}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {report.serverId ? `#${report.serverId.slice(-6)}` : `local:${report.localId.slice(0, 8)}`}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-700 dark:text-slate-300">
                      {report.location}
                    </td>
                    <td className="px-4 py-3">
                      <PriorityBadge priority={report.priority} />
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={report.status} />
                    </td>
                    <td className="px-4 py-3">
                      <SyncBadge syncStatus={report.syncStatus} />
                    </td>
                    {showCreatorColumn && (
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {report.createdByName}
                      </td>
                    )}
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                      {report.assignedToName || 'Unassigned'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                      {formatDateTime(report.reportedAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSelectReport(report)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <span>
              Showing {pageItems.length} of {filtered.length} report(s)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-slate-200 p-1 disabled:opacity-40 dark:border-slate-700"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span>
                Page {currentPage} of {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded border border-slate-200 p-1 disabled:opacity-40 dark:border-slate-700"
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
