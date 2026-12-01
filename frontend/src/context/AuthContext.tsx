import axios from 'axios';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { db, getSyncMetadata, setSyncMetadata } from '../database/db';
import { authApi } from '../services/api';
import type { UserProfile } from '../types';

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isOfflineSession: boolean;
  offlineSessionExpiresAt: string | null;
  login: (email: string, password: string) => Promise<UserProfile>;
  register: (fullName: string, email: string, password: string) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const DEFAULT_OFFLINE_TTL_HOURS =
  Number(import.meta.env.VITE_OFFLINE_SESSION_TTL_HOURS) || 72;

async function cacheUserSession(user: UserProfile, ttlHours: number) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlHours * 60 * 60 * 1000).toISOString();
  await db.cachedUsers.put({
    id: user._id,
    user,
    authenticatedAt: now.toISOString(),
    expiresAt,
  });
  await setSyncMetadata('lastKnownUserId', user._id);
  return expiresAt;
}

async function clearCachedSession() {
  const lastId = await getSyncMetadata('lastKnownUserId');
  if (lastId) {
    await db.cachedUsers.delete(lastId);
  }
  await db.syncMetadata.delete('lastKnownUserId');
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isOfflineSession, setIsOfflineSession] = useState(false);
  const [offlineSessionExpiresAt, setOfflineSessionExpiresAt] = useState<string | null>(null);

  const restoreSession = useCallback(async () => {
    setLoading(true);
    try {
      const { user: serverUser, offlineSessionTtlHours } = await authApi.me();
      const expiresAt = await cacheUserSession(
        serverUser,
        offlineSessionTtlHours || DEFAULT_OFFLINE_TTL_HOURS
      );
      setUser(serverUser);
      setIsOfflineSession(false);
      setOfflineSessionExpiresAt(expiresAt);
    } catch (err) {
      // If backend explicitly rejected session (401/403), do NOT allow offline fallback
      if (axios.isAxiosError(err) && err.response && [401, 403].includes(err.response.status)) {
        await clearCachedSession();
        setUser(null);
        setIsOfflineSession(false);
        setOfflineSessionExpiresAt(null);
      } else {
        // Network or server unreachable -> check bounded device-cached session
        const lastId = await getSyncMetadata('lastKnownUserId');
        const cached = lastId ? await db.cachedUsers.get(lastId) : undefined;
        if (cached && new Date(cached.expiresAt).getTime() > Date.now() && cached.user.accountStatus === 'ACTIVE') {
          setUser(cached.user);
          setIsOfflineSession(true);
          setOfflineSessionExpiresAt(cached.expiresAt);
        } else {
          setUser(null);
          setIsOfflineSession(false);
          setOfflineSessionExpiresAt(null);
        }
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  const login = async (email: string, password: string) => {
    const { user: loggedInUser, offlineSessionTtlHours } = await authApi.login({ email, password });
    const expiresAt = await cacheUserSession(
      loggedInUser,
      offlineSessionTtlHours || DEFAULT_OFFLINE_TTL_HOURS
    );
    setUser(loggedInUser);
    setIsOfflineSession(false);
    setOfflineSessionExpiresAt(expiresAt);
    return loggedInUser;
  };

  const register = async (fullName: string, email: string, password: string) => {
    const { user: registeredUser, offlineSessionTtlHours } = await authApi.register({
      fullName,
      email,
      password,
    });
    const expiresAt = await cacheUserSession(
      registeredUser,
      offlineSessionTtlHours || DEFAULT_OFFLINE_TTL_HOURS
    );
    setUser(registeredUser);
    setIsOfflineSession(false);
    setOfflineSessionExpiresAt(expiresAt);
    return registeredUser;
  };

  const logout = async () => {
    try {
      await authApi.logout();
    } catch {
      // Still clear local session even if offline
    }
    await clearCachedSession();
    setUser(null);
    setIsOfflineSession(false);
    setOfflineSessionExpiresAt(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isOfflineSession,
        offlineSessionExpiresAt,
        login,
        register,
        logout,
        refreshSession: restoreSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
