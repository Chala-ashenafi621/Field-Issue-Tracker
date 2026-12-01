import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { ReportDetailModal } from '../../components/reports/ReportDetailModal';
import { ReportsTable } from '../../components/reports/ReportsTable';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { mergeServerReports } from '../../database/reportStore';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { reportsApi } from '../../services/api';
import type { ReportRecord, ReportStatus } from '../../types';

export function CoordinatorReportsPage({
  statusFilter,
  title,
}: {
  statusFilter?: ReportStatus;
  title: string;
}) {
  const { connectivity } = useSync();
  const [selectedReport, setSelectedReport] = useState<ReportRecord | null>(null);

  const reports = useLiveQuery(async () => {
    const all = await db.reports.filter((r) => r.status !== 'Draft').toArray();
    return statusFilter ? all.filter((r) => r.status === statusFilter) : all;
  }, [statusFilter], []);

  const refresh = () => {
    if (connectivity !== 'online') return;
    reportsApi
      .list({ limit: 100, status: statusFilter })
      .then((res) => mergeServerReports(res.items))
      .catch(() => {});
  };

  useEffect(() => {
    refresh();
  }, [connectivity, statusFilter]);

  return (
    <DashboardLayout title={title}>
      <ReportsTable
        reports={reports}
        onSelectReport={setSelectedReport}
        initialStatusFilter={statusFilter || 'ALL'}
        hideStatusFilter={Boolean(statusFilter)}
      />
      <ReportDetailModal
        report={selectedReport}
        onClose={() => setSelectedReport(null)}
        onUpdated={refresh}
      />
    </DashboardLayout>
  );
}
