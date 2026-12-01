import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import { ActivityList, type ActivityRow } from '../../components/dashboard/ActivityList';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { activitiesApi } from '../../services/api';

export function WorkerActivitiesPage() {
  const { user } = useAuth();
  const { connectivity } = useSync();
  const [serverItems, setServerItems] = useState<ActivityRow[]>([]);

  const localItems = useLiveQuery(
    () => (user ? db.activities.where('actorId').equals(user._id).toArray() : []),
    [user?._id],
    []
  );

  useEffect(() => {
    if (connectivity !== 'online') return;
    activitiesApi
      .list({ limit: 50 })
      .then((res) => setServerItems(res.items as ActivityRow[]))
      .catch(() => {});
  }, [connectivity]);

  const combined = useMemo(() => {
    const locals: ActivityRow[] = localItems
      .filter((l) => l.isLocalOnly)
      .map((l) => ({
        activityId: l.activityId,
        action: l.action,
        description: l.description,
        actorName: l.actorName,
        actorRole: l.actorRole,
        timestamp: l.timestamp,
        isLocalOnly: true,
      }));
    return [...locals, ...serverItems].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
    );
  }, [localItems, serverItems]);

  return (
    <DashboardLayout title="Activity History">
      <ActivityList items={combined} />
    </DashboardLayout>
  );
}
