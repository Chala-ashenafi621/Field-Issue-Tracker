import { SyncMonitorPanel } from '../../components/synchronization/SyncMonitorPanel';
import { DashboardLayout } from '../../layouts/DashboardLayout';

export function WorkerSyncPage() {
  return (
    <DashboardLayout title="Synchronization Status">
      <SyncMonitorPanel />
    </DashboardLayout>
  );
}
