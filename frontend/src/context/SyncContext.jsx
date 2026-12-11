import { createContext, useCallback, useContext, useRef, useState } from 'react';
import { apiRequest } from '../services/api';
import { usePolling } from '../hooks/usePolling';
import { useAuth } from './AuthContext';

const SyncContext = createContext(null);

export function SyncProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const [syncVersion, setSyncVersion] = useState(1);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const [activeAlerts, setActiveAlerts] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const lastVersionRef = useRef(null);

  const checkSync = useCallback(async (forceBump = false) => {
    if (!isAuthenticated) return;
    try {
      setIsSyncing(true);
      const data = await apiRequest('/api/dashboard/sync-state');
      setUnreadAlerts(data.unread_alerts || 0);
      setActiveAlerts(data.active_alerts || 0);
      setLastSyncedAt(data.server_time || new Date().toISOString());

      if (
        forceBump ||
        (lastVersionRef.current !== null && data.sync_version !== lastVersionRef.current)
      ) {
        setSyncVersion((prev) => prev + 1);
      }
      lastVersionRef.current = data.sync_version;
    } catch {
      // Silent retry on next poll interval
    } finally {
      setIsSyncing(false);
    }
  }, [isAuthenticated]);

  const notifyMutation = useCallback(() => {
    setSyncVersion((prev) => prev + 1);
    checkSync(false);
  }, [checkSync]);

  // Serverless-compatible near-real-time polling every 8 seconds when tab is active
  usePolling(() => {
    checkSync(false);
  }, 8000, isAuthenticated);

  return (
    <SyncContext.Provider
      value={{
        syncVersion,
        unreadAlerts,
        activeAlerts,
        lastSyncedAt,
        isSyncing,
        checkSync,
        notifyMutation,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync() {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside SyncProvider');
  return ctx;
}
