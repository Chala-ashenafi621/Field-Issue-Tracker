import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import { ReportDetailModal } from '../../components/reports/ReportDetailModal';
import { ReportsTable } from '../../components/reports/ReportsTable';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { mergeServerReports } from '../../database/reportStore';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { reportsApi } from '../../services/api';
import type { ReportRecord } from '../../types';

export function AdminReportsPage() {
  const { connectivity } = useSync();
  const [selectedReport, setSelectedReport] = useState<ReportRecord | null>(null);
  const reports = useLiveQuery(() => db.reports.toArray(), [], []);

  const refresh = () => {
    if (connectivity !== 'online') return;
    reportsApi
      .list({ limit: 100 })
      .then((res) => mergeServerReports(res.items))
      .catch(() => {});
  };

  useEffect(() => {
    refresh();
  }, [connectivity]);

  return (
    <DashboardLayout title="All System Reports">
      <ReportsTable reports={reports} onSelectReport={setSelectedReport} />
      <ReportDetailModal
        report={selectedReport}
        onClose={() => setSelectedReport(null)}
        onUpdated={refresh}
      />
    </DashboardLayout>
  );
}
