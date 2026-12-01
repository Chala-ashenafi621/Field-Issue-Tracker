import { Activity } from 'lucide-react';
import { formatDateTime } from '../../utils/format';
import { EmptyState } from '../ui/EmptyState';

export interface ActivityRow {
  _id?: string;
  activityId?: string;
  action: string;
  description: string;
  actorRole?: string;
  actorName?: string;
  actorId?: { fullName?: string; role?: string } | string;
  timestamp: string;
  isLocalOnly?: boolean;
}

export function ActivityList({ items }: { items: ActivityRow[] }) {
  if (items.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="No activity recorded yet"
        description="System events, report submissions, assignments, and sync logs appear here."
      />
    );
  }

  return (
    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white shadow-sm dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
      {items.map((item, idx) => {
        const actor =
          item.actorName ||
          (typeof item.actorId === 'object' && item.actorId?.fullName) ||
          item.actorRole ||
          'System';
        return (
          <div key={item._id || item.activityId || idx} className="flex items-start gap-3 p-4">
            <div className="mt-0.5 rounded-lg bg-slate-100 p-2 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <Activity className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-900 dark:text-white">
                  {item.description}
                </p>
                <span className="text-xs text-slate-400">{formatDateTime(item.timestamp)}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono text-[11px] uppercase">{item.action}</span>
                <span>•</span>
                <span>{actor}</span>
                {item.isLocalOnly && (
                  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                    Local Offline Event
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
