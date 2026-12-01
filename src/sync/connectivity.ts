import { apiClient } from '../services/api';
import type { ConnectivityState } from '../types';

export async function probeConnectivity(): Promise<ConnectivityState> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'offline';
  }

  try {
    const res = await apiClient.get<{ success: boolean; data: { status: string } }>('/health', {
      timeout: 4500,
    });
    if (res.data?.success) {
      return 'online';
    }
    return 'server_unavailable';
  } catch {
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      return 'offline';
    }
    return 'server_unavailable';
  }
}
