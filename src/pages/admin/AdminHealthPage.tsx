import { useLiveQuery } from 'dexie-react-hooks';
import { Database, HardDrive, HeartPulse, Server } from 'lucide-react';
import { useEffect, useState } from 'react';
import { StatCard } from '../../components/ui/StatCard';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { dashboardApi } from '../../services/api';
import { formatDateTime } from '../../utils/format';

export function AdminHealthPage() {
  const { connectivity, checkConnection } = useSync();
  const [health, setHealth] = useState<{
    status: string;
    uptimeSeconds: number;
    database: string;
    timestamp: string;
  } | null>(null);

  const localReportsCount = useLiveQuery(() => db.reports.count(), [], 0);
  const localQueueCount = useLiveQuery(() => db.syncQueue.count(), [], 0);

  const refreshHealth = async () => {
    await checkConnection();
    try {
      const h = await dashboardApi.getHealth();
      setHealth(h);
    } catch {
      setHealth(null);
    }
  };

  useEffect(() => {
    refreshHealth();
  }, []);

  return (
    <DashboardLayout title="System Health & Diagnostics">
      <div className="space-y-6">
        <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Backend & PostgreSQL Connectivity
            </h2>
            <p className="text-xs text-slate-500">
              Last probe: {health ? formatDateTime(health.timestamp) : 'Unavailable'}
            </p>
          </div>
          <button
            type="button"
            onClick={refreshHealth}
            className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
          >
            Run Health Probe
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="API Status"
            value={health?.status || connectivity}
            icon={Server}
            tone={health?.status === 'ok' ? 'green' : 'red'}
          />
          <StatCard
            label="PostgreSQL Status"
            value={health?.database || 'disconnected'}
            icon={Database}
            tone={health?.database === 'connected' ? 'green' : 'red'}
          />
          <StatCard
            label="Backend Uptime"
            value={health ? `${health.uptimeSeconds}s` : '—'}
            icon={HeartPulse}
            tone="blue"
          />
          <StatCard
            label="IndexedDB Cache"
            value={`${localReportsCount} reports / ${localQueueCount} queued`}
            icon={HardDrive}
            tone="navy"
          />
        </div>
      </div>
    </DashboardLayout>
  );
}
