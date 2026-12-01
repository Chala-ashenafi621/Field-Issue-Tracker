import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useSync } from '../../context/SyncContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { dashboardApi } from '../../services/api';

export function CoordinatorAnalyticsPage() {
  const { connectivity } = useSync();
  const [categoryData, setCategoryData] = useState<Array<{ category: string; count: number }>>([]);
  const [priorityData, setPriorityData] = useState<Array<{ priority: string; count: number }>>([]);

  useEffect(() => {
    if (connectivity !== 'online') return;
    dashboardApi
      .getCoordinator()
      .then((res) => {
        setCategoryData(
          (res.categoryBreakdown as Array<{ category: string; count: number }>) || []
        );
        setPriorityData(
          (res.priorityBreakdown as Array<{ priority: string; count: number }>) || []
        );
      })
      .catch(() => {});
  }, [connectivity]);

  return (
    <DashboardLayout title="Team Performance Analytics">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
            Team Reports by Category
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h3 className="mb-3 text-sm font-semibold text-slate-900 dark:text-white">
            Team Reports by Priority
          </h3>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={priorityData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#4F46E5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
