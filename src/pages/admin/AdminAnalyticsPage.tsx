import { BarChart3, Database, HeartPulse, Server } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatCard } from '../../components/ui/StatCard';
import { useSync } from '../../context/SyncContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { dashboardApi } from '../../services/api';

const PIE_COLORS = ['#2563EB', '#4F46E5', '#10B981', '#F59E0B', '#EF4444', '#64748B', '#8B5CF6'];

export function AdminAnalyticsPage() {
  const { connectivity } = useSync();
  const [data, setData] = useState<{
    stats: Record<string, string | number>;
    statusBreakdown: Array<{ status: string; count: number }>;
  } | null>(null);
  const [health, setHealth] = useState<{
    status: string;
    uptimeSeconds: number;
    database: string;
  } | null>(null);

  useEffect(() => {
    if (connectivity !== 'online') return;
    dashboardApi
      .getAdmin()
      .then((res) =>
        setData({
          stats: (res.stats as Record<string, string | number>) || {},
          statusBreakdown: (res.statusBreakdown as Array<{ status: string; count: number }>) || [],
        })
      )
      .catch(() => {});
    dashboardApi.getHealth().then(setHealth).catch(() => {});
  }, [connectivity]);

  const userMix = [
    { name: 'Approved Coord', count: Number(data?.stats.approvedCoordinators || 0) },
    { name: 'Pending Coord', count: Number(data?.stats.pendingCoordinators || 0) },
    { name: 'Approved Workers', count: Number(data?.stats.approvedWorkers || 0) },
    { name: 'Pending Workers', count: Number(data?.stats.pendingWorkers || 0) },
  ];

  return (
    <DashboardLayout title="Platform Analytics & System Health">
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard
            label="API Health"
            value={health?.status || connectivity}
            icon={Server}
            tone={health?.status === 'ok' ? 'green' : 'orange'}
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
            label="Synced Reports"
            value={data?.stats.synchronizedReports ?? '—'}
            icon={BarChart3}
            tone="navy"
          />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
              Report Workflow Distribution
            </h3>
            <div className="h-72 w-full">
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
              Account Approval Mix
            </h3>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={userMix}
                    dataKey="count"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={95}
                    label
                  >
                    {userMix.map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
