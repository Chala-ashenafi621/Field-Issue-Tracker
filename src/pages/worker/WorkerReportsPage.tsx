import { useLiveQuery } from 'dexie-react-hooks';
import { FilePlus2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ReportDetailModal } from '../../components/reports/ReportDetailModal';
import { ReportsTable } from '../../components/reports/ReportsTable';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { mergeServerReports } from '../../database/reportStore';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { reportsApi } from '../../services/api';
import type { ReportRecord } from '../../types';

export function WorkerReportsPage({ draftsOnly = false }: { draftsOnly?: boolean }) {
  const { user } = useAuth();
  const { connectivity } = useSync();
  const [selectedReport, setSelectedReport] = useState<ReportRecord | null>(null);

  const reports = useLiveQuery(async () => {
    if (!user) return [];
    const list = await db.reports.where('createdById').equals(user._id).toArray();
    return draftsOnly ? list.filter((r) => r.status === 'Draft') : list;
  }, [user?._id, draftsOnly], []);

  const refreshFromServer = () => {
    if (connectivity !== 'online') return;
    reportsApi
      .list({ limit: 100 })
      .then((res) => mergeServerReports(res.items))
      .catch(() => {});
  };

  useEffect(() => {
    refreshFromServer();
  }, [connectivity]);

  return (
    <DashboardLayout title={draftsOnly ? 'Saved Drafts' : 'My Reports'}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {draftsOnly
              ? 'Draft reports saved locally or on the server awaiting completion.'
              : 'All infrastructure issue reports created by your account.'}
          </p>
          <Link
            to="/worker/create"
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
          >
            <FilePlus2 className="h-4 w-4" />
            Create Report
          </Link>
        </div>

        <ReportsTable
          reports={reports}
          onSelectReport={setSelectedReport}
          hideStatusFilter={draftsOnly}
          showCreatorColumn={false}
        />
      </div>

      <ReportDetailModal
        report={selectedReport}
        onClose={() => setSelectedReport(null)}
        onUpdated={refreshFromServer}
      />
    </DashboardLayout>
  );
}
