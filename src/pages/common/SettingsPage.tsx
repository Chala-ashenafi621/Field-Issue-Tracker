import { HardDrive, Moon, RefreshCw, Sun } from 'lucide-react';
import { useState } from 'react';
import { useSync } from '../../context/SyncContext';
import { useTheme } from '../../context/ThemeContext';
import { db } from '../../database/db';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { connectivity, triggerSync, isSyncing } = useSync();
  const [cacheMessage, setCacheMessage] = useState<string | null>(null);

  const handleClearSyncedCache = async () => {
    const synced = await db.reports.where('syncStatus').equals('SYNCED').toArray();
    await db.reports.bulkDelete(synced.map((s) => s.localId));
    setCacheMessage(
      `Cleared ${synced.length} already-synchronized cached report(s) from IndexedDB. Pending/failed unsynced reports were preserved.`
    );
  };

  return (
    <DashboardLayout title="Application Settings">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Appearance</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Choose Light or Dark theme for indoor or field visibility.
          </p>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium ${
                theme === 'light'
                  ? 'border-brand-600 bg-brand-50 text-brand-700'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              <Sun className="h-4 w-4" />
              Light Mode
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium ${
                theme === 'dark'
                  ? 'border-brand-600 bg-brand-950/60 text-blue-300'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              <Moon className="h-4 w-4" />
              Dark Mode
            </button>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Offline Storage & Sync Controls
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage IndexedDB cached data safely without losing unsynchronized field reports.
          </p>

          {cacheMessage && (
            <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              {cacheMessage}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={connectivity !== 'online' || isSyncing}
              onClick={() => triggerSync()}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
              Force Synchronization
            </button>
            <button
              type="button"
              onClick={handleClearSyncedCache}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <HardDrive className="h-4 w-4" />
              Prune Synced Local Cache
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
