import { useEffect, useState } from 'react';
import { ActivityList, type ActivityRow } from '../../components/dashboard/ActivityList';
import { useSync } from '../../context/SyncContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { activitiesApi } from '../../services/api';

export function CoordinatorActivitiesPage() {
  const { connectivity } = useSync();
  const [items, setItems] = useState<ActivityRow[]>([]);

  useEffect(() => {
    if (connectivity !== 'online') return;
    activitiesApi
      .list({ limit: 50 })
      .then((res) => setItems(res.items as ActivityRow[]))
      .catch(() => {});
  }, [connectivity]);

  return (
    <DashboardLayout title="Coordinator Activity History">
      <ActivityList items={items} />
    </DashboardLayout>
  );
}
