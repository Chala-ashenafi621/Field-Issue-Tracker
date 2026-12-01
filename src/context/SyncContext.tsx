import { useLiveQuery } from 'dexie-react-hooks';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { db, getSyncMetadata } from '../database/db';
import { probeConnectivity } from '../sync/connectivity';
import { runSynchronization, type SyncRunSummary } from '../sync/syncEngine';
import type { ConnectivityState } from '../types';
import { useAuth } from './AuthContext';

interface SyncContextValue {
  connectivity: ConnectivityState;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  lastSyncAt: string | null;
  lastSummary: SyncRunSummary | null;
  triggerSync: (options?: { forceRetryFailed?: boolean }) => Promise<SyncRunSummary | null>;
  checkConnection: () => Promise<ConnectivityState>;
}

const SyncContext = createContext<SyncContextValue | undefined>(undefined);

export function SyncProvider({ children }: { children: ReactNode }) {
  const { user, refreshSession, isOfflineSession } = useAuth();
  const [connectivity, setConnectivity] = useState<ConnectivityState>(
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'connecting'
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [lastSummary, setLastSummary] = useState<SyncRunSummary | null>(null);
  const prevConnectivityRef = useRef<ConnectivityState>(connectivity);

  const queueItems = useLiveQuery(() => db.syncQueue.toArray(), [], []);
  const pendingCount = queueItems.filter(
    (q) => q.status === 'PENDING' || q.status === 'SYNCING'
  ).length;
  const failedCount = queueItems.filter((q) => q.status === 'FAILED').length;

  useEffect(() => {
    getSyncMetadata('lastSyncAt').then((val) => {
      if (val) setLastSyncAt(val);
    });
  }, []);

  const triggerSync = useCallback(
    async (options: { forceRetryFailed?: boolean } = {}) => {
      if (!user) return null;
      setIsSyncing(true);
      try {
        const summary = await runSynchronization(user, options);
        setLastSummary(summary);
        if (!summary.skippedReason) {
          setLastSyncAt(summary.completedAt);
        }
        return summary;
      } finally {
        setIsSyncing(false);
      }
    },
    [user]
  );

  const checkConnection = useCallback(async () => {
    setConnectivity((prev) => (prev === 'offline' ? 'connecting' : prev));
    const state = await probeConnectivity();
    const prevState = prevConnectivityRef.current;
    prevConnectivityRef.current = state;
    setConnectivity(state);

    // When backend becomes reachable after being offline/unavailable, refresh session & auto-sync
    if (state === 'online' && prevState !== 'online' && user) {
      if (isOfflineSession) {
        await refreshSession();
      }
      await triggerSync();
    }
    return state;
  }, [user, isOfflineSession, refreshSession, triggerSync]);

  useEffect(() => {
    checkConnection();

    const handleOnline = () => {
      setConnectivity('connecting');
      checkConnection();
    };
    const handleOffline = () => {
      prevConnectivityRef.current = 'offline';
      setConnectivity('offline');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const interval = window.setInterval(() => {
      checkConnection();
    }, 20000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.clearInterval(interval);
    };
  }, [checkConnection]);

  // Automatic initial sync when logged in and online
  useEffect(() => {
    if (user && connectivity === 'online' && !isOfflineSession) {
      triggerSync();
    }
  }, [user?._id, connectivity === 'online']);

  // Background retry loop for retryable queue items whose backoff elapsed
  useEffect(() => {
    if (!user || connectivity !== 'online') return;
    const retryInterval = window.setInterval(async () => {
      const due = await db.syncQueue
        .filter(
          (q) =>
            !q.permanentFailure &&
            q.retryCount < q.maxRetries &&
            new Date(q.nextRetryAt).getTime() <= Date.now()
        )
        .count();
      if (due > 0) {
        triggerSync();
      }
    }, 15000);

    return () => window.clearInterval(retryInterval);
  }, [user, connectivity, triggerSync]);

  return (
    <SyncContext.Provider
      value={{
        connectivity,
        isSyncing,
        pendingCount,
        failedCount,
        lastSyncAt,
        lastSummary,
        triggerSync,
        checkConnection,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync() {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used within SyncProvider');
  return ctx;
}
