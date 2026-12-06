import axios from 'axios';
import type {
  AccountStatus,
  ActivityRecord,
  ApiEnvelope,
  ApprovedCoordinatorOption,
  NotificationRecord,
  ReportCategory,
  ReportPriority,
  ReportRecord,
  ReportStatus,
  SyncLogEntry,
  UserProfile,
  UserRole,
} from '../types';

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  withCredentials: true,
  timeout: 10000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export interface RawServerReport {
  _id: string;
  localId: string;
  title?: string;
  category: ReportCategory;
  description: string;
  location: string;
  priority: ReportPriority;
  status: ReportStatus;
  photoDataUrl?: string;
  photoName?: string;
  reportedAt: string;
  createdBy: string | { _id: string; fullName: string; email?: string; role?: string };
  assignedTo?: string | { _id: string; fullName: string; email?: string; role?: string } | null;
  version: number;
  rejectionReason?: string;
  reopenReason?: string;
  correctionNote?: string;
  lastSyncedAt?: string;
  statusHistory?: Array<{
    previousStatus: ReportStatus | null;
    newStatus: ReportStatus;
    changedBy: string | { _id: string; fullName: string };
    reason?: string;
    changedAt: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export function normalizeServerReport(raw: RawServerReport): ReportRecord {
  const createdByObj =
    typeof raw.createdBy === 'object' && raw.createdBy !== null ? raw.createdBy : null;
  const assignedToObj =
    typeof raw.assignedTo === 'object' && raw.assignedTo !== null ? raw.assignedTo : null;

  return {
    localId: raw.localId,
    serverId: raw._id,
    title: raw.title || `${raw.category} Issue — ${raw.location}`,
    category: raw.category,
    description: raw.description,
    location: raw.location,
    priority: raw.priority,
    status: raw.status,
    syncStatus: 'SYNCED',
    photoDataUrl: raw.photoDataUrl,
    photoName: raw.photoName,
    reportedAt: raw.reportedAt,
    createdById: createdByObj ? createdByObj._id : String(raw.createdBy),
    createdByName: createdByObj ? createdByObj.fullName : 'Field Worker',
    createdByEmail: createdByObj?.email,
    assignedToId: assignedToObj ? assignedToObj._id : raw.assignedTo ? String(raw.assignedTo) : null,
    assignedToName: assignedToObj ? assignedToObj.fullName : null,
    version: raw.version,
    rejectionReason: raw.rejectionReason,
    reopenReason: raw.reopenReason,
    correctionNote: raw.correctionNote,
    lastSyncedAt: raw.lastSyncedAt || raw.updatedAt,
    statusHistory: raw.statusHistory,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export function getApiErrorMessage(err: unknown, fallback = 'Request failed'): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as
      | { error?: { message?: string; details?: Array<{ message: string }> } }
      | undefined;
    if (data?.error?.details && Array.isArray(data.error.details) && data.error.details.length > 0) {
      return data.error.details.map((d) => d.message).join('; ');
    }
    if (data?.error?.message) return data.error.message;
    if (!err.response) return 'Network or server connection unavailable';
  }
  if (err instanceof Error) return err.message;
  return fallback;
}

export function getApiErrorMeta(err: unknown): {
  code?: string;
  accountStatus?: AccountStatus;
  rejectionReason?: string;
} {
  if (!axios.isAxiosError(err)) return {};
  const errBody = (err.response?.data as {
    error?: {
      code?: string;
      details?: { accountStatus?: AccountStatus; rejectionReason?: string };
    };
  })?.error;
  return {
    code: errBody?.code,
    accountStatus: errBody?.details?.accountStatus,
    rejectionReason: errBody?.details?.rejectionReason,
  };
}

export const authApi = {
  async listApprovedCoordinators() {
    const res = await apiClient.get<ApiEnvelope<ApprovedCoordinatorOption[]>>('/auth/coordinators');
    return res.data.data;
  },
  async register(payload: {
    fullName: string;
    email: string;
    password: string;
    role: 'FIELD_WORKER' | 'COORDINATOR';
    assignedCoordinatorId?: string;
  }) {
    const res = await apiClient.post<
      ApiEnvelope<{ user: UserProfile; requiresApproval: boolean }>
    >('/auth/register', payload);
    return res.data.data;
  },
  async login(payload: { email: string; password: string; rememberMe?: boolean }) {
    const res = await apiClient.post<
      ApiEnvelope<{ user: UserProfile; offlineSessionTtlHours: number }>
    >('/auth/login', payload);
    return res.data.data;
  },
  async logout() {
    await apiClient.post('/auth/logout');
  },
  async me() {
    const res = await apiClient.get<
      ApiEnvelope<{ user: UserProfile; offlineSessionTtlHours: number }>
    >('/auth/me');
    return res.data.data;
  },
  async forgotPassword(email: string) {
    const res = await apiClient.post<ApiEnvelope<{ message: string }>>('/auth/forgot-password', {
      email,
    });
    return res.data.data;
  },
  async resetPassword(token: string, password: string) {
    const res = await apiClient.post<ApiEnvelope<{ reset: boolean }>>('/auth/reset-password', {
      token,
      password,
    });
    return res.data.data;
  },
  async changePassword(currentPassword: string, newPassword: string) {
    const res = await apiClient.post<ApiEnvelope<{ user: UserProfile }>>('/auth/change-password', {
      currentPassword,
      newPassword,
    });
    return res.data.data;
  },
};

export const reportsApi = {
  async list(params?: Record<string, string | number | undefined>) {
    const res = await apiClient.get<ApiEnvelope<RawServerReport[]>>('/reports', { params });
    return {
      items: res.data.data.map(normalizeServerReport),
      meta: res.data.meta,
    };
  },
  async getById(id: string) {
    const res = await apiClient.get<ApiEnvelope<RawServerReport>>(`/reports/${id}`);
    return normalizeServerReport(res.data.data);
  },
  async create(payload: {
    localId: string;
    category: ReportCategory;
    description: string;
    location: string;
    priority: ReportPriority;
    status: 'Draft' | 'Submitted';
    reportedAt: string;
  }) {
    const res = await apiClient.post<ApiEnvelope<RawServerReport>>('/reports', payload);
    return normalizeServerReport(res.data.data);
  },
  async update(
    id: string,
    payload: {
      category?: ReportCategory;
      description?: string;
      location?: string;
      priority?: ReportPriority;
      reportedAt?: string;
      version?: number;
      resubmit?: boolean;
      correctionNote?: string;
    }
  ) {
    const res = await apiClient.put<ApiEnvelope<RawServerReport>>(`/reports/${id}`, payload);
    return normalizeServerReport(res.data.data);
  },
  async updateStatus(
    id: string,
    payload: { status: ReportStatus; assignedTo?: string; reason?: string; version?: number }
  ) {
    const res = await apiClient.patch<ApiEnvelope<RawServerReport>>(`/reports/${id}/status`, payload);
    return normalizeServerReport(res.data.data);
  },
  async remove(id: string) {
    await apiClient.delete(`/reports/${id}`);
  },
};

export const syncApi = {
  async syncBatch(
    reports: Array<{
      localId: string;
      operation: 'CREATE' | 'UPDATE' | 'SUBMIT' | 'RESUBMIT';
      title?: string;
      category: ReportCategory;
      description: string;
      location: string;
      priority: ReportPriority;
      status: ReportStatus;
      photoDataUrl?: string;
      photoName?: string;
      reportedAt: string;
      baseVersion?: number;
      clientUpdatedAt?: string;
      correctionNote?: string;
      attemptCount: number;
    }>
  ) {
    const res = await apiClient.post<
      ApiEnvelope<{
        results: Array<{
          localId: string;
          outcome: 'SYNCED' | 'DUPLICATE_IDEMPOTENT' | 'CONFLICT' | 'FAILED';
          report?: RawServerReport;
          errorCode?: string;
          message: string;
        }>;
        serverUpdates: RawServerReport[];
      }>
    >('/sync/reports', { reports });
    return res.data.data;
  },
  async getStatus() {
    const res = await apiClient.get<
      ApiEnvelope<{
        totalSyncs: number;
        successCount: number;
        duplicateCount: number;
        conflictCount: number;
        failedCount: number;
        lastSyncAt: string | null;
      }>
    >('/sync/status');
    return res.data.data;
  },
  async getLogs(params?: { result?: string; page?: number; limit?: number }) {
    const res = await apiClient.get<ApiEnvelope<SyncLogEntry[]>>('/sync/logs', { params });
    return { items: res.data.data, meta: res.data.meta };
  },
};

export const usersApi = {
  async list(params?: Record<string, string | number | undefined>) {
    const res = await apiClient.get<ApiEnvelope<UserProfile[]>>('/users', { params });
    return { items: res.data.data, meta: res.data.meta };
  },
  async listAssignees() {
    const res = await apiClient.get<
      ApiEnvelope<Array<{ _id: string; fullName: string; role: UserRole }>>
    >('/users/assignees');
    return res.data.data;
  },
  async create(payload: {
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
    accountStatus?: AccountStatus;
    assignedCoordinatorId?: string;
  }) {
    const res = await apiClient.post<ApiEnvelope<UserProfile>>('/users', payload);
    return res.data.data;
  },
  async update(id: string, payload: { fullName?: string; email?: string }) {
    const res = await apiClient.patch<ApiEnvelope<UserProfile>>(`/users/${id}`, payload);
    return res.data.data;
  },
  async updateStatus(id: string, accountStatus: AccountStatus, reason?: string) {
    const res = await apiClient.patch<ApiEnvelope<UserProfile>>(`/users/${id}/status`, {
      accountStatus,
      reason,
    });
    return res.data.data;
  },
  async assignCoordinator(id: string, coordinatorId: string, reason?: string) {
    const res = await apiClient.patch<ApiEnvelope<UserProfile>>(`/users/${id}/coordinator`, {
      coordinatorId,
      reason,
    });
    return res.data.data;
  },
  async updateRole(id: string, role: UserRole) {
    const res = await apiClient.patch<ApiEnvelope<UserProfile>>(`/users/${id}/role`, { role });
    return res.data.data;
  },
};

export const activitiesApi = {
  async list(params?: { page?: number; limit?: number; action?: string }) {
    const res = await apiClient.get<ApiEnvelope<unknown[]>>('/activities', { params });
    return { items: res.data.data, meta: res.data.meta };
  },
  async listForReport(reportId: string): Promise<ActivityRecord[]> {
    const res = await apiClient.get<ApiEnvelope<ActivityRecord[]>>(`/activities/${reportId}`);
    return res.data.data;
  },
};

export const notificationsApi = {
  async list(params?: { unreadOnly?: boolean; page?: number; limit?: number }) {
    const res = await apiClient.get<ApiEnvelope<NotificationRecord[]>>('/notifications', {
      params,
    });
    return { items: res.data.data, meta: res.data.meta };
  },
  async markRead(id: string) {
    const res = await apiClient.patch<ApiEnvelope<NotificationRecord>>(
      `/notifications/${id}/read`
    );
    return res.data.data;
  },
  async markAllRead() {
    const res = await apiClient.patch<ApiEnvelope<{ updatedCount: number }>>(
      '/notifications/read-all'
    );
    return res.data.data;
  },
};

export const dashboardApi = {
  async getWorker() {
    const res = await apiClient.get<ApiEnvelope<Record<string, unknown>>>('/dashboard/worker');
    return res.data.data;
  },
  async getCoordinator() {
    const res = await apiClient.get<ApiEnvelope<Record<string, unknown>>>('/dashboard/coordinator');
    return res.data.data;
  },
  async getAdmin() {
    const res = await apiClient.get<ApiEnvelope<Record<string, unknown>>>('/dashboard/admin');
    return res.data.data;
  },
  async getHealth() {
    const res = await apiClient.get<
      ApiEnvelope<{ status: string; uptimeSeconds: number; database: string; timestamp: string }>
    >('/health');
    return res.data.data;
  },
};
