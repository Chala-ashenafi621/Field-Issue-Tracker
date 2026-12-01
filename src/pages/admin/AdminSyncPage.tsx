import { SyncMonitorPanel } from '../../components/synchronization/SyncMonitorPanel';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function AdminSyncPage() {
  return (
    <DashboardLayout title="Synchronization Monitoring">
      <SyncMonitorPanel showServerLogs />
    </DashboardLayout>
  );
}
