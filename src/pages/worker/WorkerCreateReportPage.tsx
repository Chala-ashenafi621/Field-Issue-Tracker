import { ReportForm } from '../../components/reports/ReportForm';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function WorkerCreateReportPage() {
  return (
    <DashboardLayout title="Create Issue Report">
      <div className="mx-auto max-w-3xl">
        <ReportForm />
      </div>
    </DashboardLayout>
  );
}
