import { useLiveQuery } from 'dexie-react-hooks';
import { AlertCircle, CheckCircle2, Clock, RefreshCw, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { syncApi } from '../../services/api';
import type { SyncLogEntry } from '../../types';
import { formatDateTime, formatRelativeTime } from '../../utils/format';
import { StatCard } from '../ui/StatCard';

export function SyncMonitorPanel({ showServerLogs = true }: { showServerLogs?: boolean }) {
  const { connectivity, isSyncing, lastSyncAt, lastSummary, triggerSync } = useSync();
  const [serverLogs, setServerLogs] = useState<SyncLogEntry[]>([]);

  const reports = useLiveQuery(() => db.reports.toArray(), [], []);
  const queue = useLiveQuery(() => db.syncQueue.toArray(), [], []);

  const pendingCount = reports.filter((r) => r.syncStatus === 'PENDING').length;
  const syncingCount = reports.filter((r) => r.syncStatus === 'SYNCING').length;
  const syncedCount = reports.filter((r) => r.syncStatus === 'SYNCED').length;
  const failedCount = reports.filter((r) => r.syncStatus === 'FAILED').length;

  const loadServerLogs = () => {
    if (connectivity !== 'online' || !showServerLogs) return;
    syncApi
      .getLogs({ limit: 30 })
      .then((res) => setServerLogs(res.items))
      .catch(() => {});
  };

  useEffect(() => {
    loadServerLogs();
  }, [connectivity, lastSyncAt]);

  const handleRetrySingle = async (localId: string, queueId?: number) => {
    if (queueId !== undefined) {
      await db.syncQueue.update(queueId, {
        status: 'PENDING',
        permanentFailure: false,
        nextRetryAt: new Date().toISOString(),
      });
    }
    await db.reports.update(localId, { syncStatus: 'PENDING' });
    await triggerSync({ forceRetryFailed: true });
    loadServerLogs();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div>
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Synchronization Engine
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Last synchronization: <strong>{formatRelativeTime(lastSyncAt)}</strong>{' '}
            {lastSyncAt ? `(${formatDateTime(lastSyncAt)})` : ''}
          </p>
          {lastSummary && (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {lastSummary.skippedReason
                ? `Skipped: ${lastSummary.skippedReason}`
                : `Last run: ${lastSummary.synced} synced, ${lastSummary.conflicts} conflict(s), ${lastSummary.failed} failed.`}
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {failedCount > 0 && (
            <button
              type="button"
              disabled={isSyncing || connectivity !== 'online'}
              onClick={async () => {
                await triggerSync({ forceRetryFailed: true });
                loadServerLogs();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Retry Failed Reports
            </button>
          )}
          <button
            type="button"
            disabled={isSyncing || connectivity !== 'online'}
            onClick={async () => {
              await triggerSync();
              loadServerLogs();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {isSyncing ? 'Synchronizing...' : 'Manual Sync Now'}
          </button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Pending" value={pendingCount} icon={Clock} tone="orange" />
        <StatCard label="Synchronizing" value={syncingCount} icon={RefreshCw} tone="blue" />
        <StatCard label="Synchronized" value={syncedCount} icon={CheckCircle2} tone="green" />
        <StatCard label="Failed" value={failedCount} icon={AlertCircle} tone="red" />
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Local IndexedDB Synchronization Queue ({queue.length})
          </h3>
        </div>
        {queue.length === 0 ? (
          <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
            All local reports are synchronized with the server.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
              <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Report UUID</th>
                  <th className="px-4 py-3">Operation</th>
                  <th className="px-4 py-3">State</th>
                  <th className="px-4 py-3">Retries</th>
                  <th className="px-4 py-3">Next Retry / Error</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {queue.map((item) => (
                  <tr key={item.localId}>
                    <td className="px-4 py-3 font-mono">{item.localId.slice(0, 12)}...</td>
                    <td className="px-4 py-3 font-medium">{item.operation}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 font-medium ${
                          item.status === 'FAILED'
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {item.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      {item.retryCount} / {item.maxRetries}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {item.lastError ? (
                        <span className="text-rose-600 dark:text-rose-400">{item.lastError}</span>
                      ) : (
                        formatDateTime(item.nextRetryAt)
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={connectivity !== 'online' || isSyncing}
                        onClick={() => handleRetrySingle(item.localId, item.id)}
                        className="rounded border border-slate-300 px-2.5 py-1 font-medium hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:hover:bg-slate-800"
                      >
                        Retry
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showServerLogs && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Server Synchronization History
            </h3>
          </div>
          {serverLogs.length === 0 ? (
            <p className="p-6 text-center text-sm text-slate-500 dark:text-slate-400">
              {connectivity === 'online'
                ? 'No server synchronization logs recorded yet.'
                : 'Connect to the backend to view server synchronization logs.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs dark:divide-slate-800">
                <thead className="bg-slate-50 uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Report Local ID</th>
                    <th className="px-4 py-3">Operation</th>
                    <th className="px-4 py-3">Result</th>
                    <th className="px-4 py-3">Attempt</th>
                    <th className="px-4 py-3">Message</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {serverLogs.map((log) => (
                    <tr key={log._id}>
                      <td className="px-4 py-3 text-slate-500">{formatDateTime(log.timestamp)}</td>
                      <td className="px-4 py-3 font-mono">{log.reportLocalId.slice(0, 12)}...</td>
                      <td className="px-4 py-3">{log.operation}</td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 font-medium ${
                            log.result === 'SUCCESS'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : log.result === 'FAILED'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {log.result}
                        </span>
                      </td>
                      <td className="px-4 py-3">{log.attemptCount}</td>
                      <td className="px-4 py-3 text-slate-500">{log.errorMessage || 'OK'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
