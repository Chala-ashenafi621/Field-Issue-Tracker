import { getDb, type DbExecutor } from '../config/db.js';
import type { ActivityAction, UserRole } from '../constants/domain.js';
import { activityRepository } from '../repositories/activity.repository.js';
import { reportRepository } from '../repositories/report.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { forbidden, notFound } from '../utils/errors.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'jwt',
  'secret',
  'cookie',
  'resettok',
]);

function stripSensitiveMetadata(metadata: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) continue;
    clean[key] = value;
  }
  return clean;
}

export const activityService = {
  async record(
    params: {
      reportId?: string | null;
      actorId: string;
      actorRole: UserRole;
      action: ActivityAction;
      description: string;
      metadata?: Record<string, unknown>;
    },
    executor: DbExecutor = getDb()
  ) {
    return activityRepository.create(
      {
        ...params,
        metadata: stripSensitiveMetadata(params.metadata ?? {}),
      },
      executor
    );
  },

  async listActivities(
    user: { id: string; role: UserRole },
    filter: { action?: ActivityAction },
    page: number,
    limit: number
  ) {
    if (user.role === 'ADMIN') {
      return activityRepository.list(filter, page, limit);
    }

    if (user.role === 'COORDINATOR') {
      const teamIds = await userRepository.findTeamWorkerIds(user.id);
      const teamReportIds = await reportRepository.listIdsForCoordinatorScope(teamIds, user.id);
      return activityRepository.list(
        {
          action: filter.action,
          actorIdsScope: [user.id, ...teamIds],
          reportIdsScope: teamReportIds,
        },
        page,
        limit
      );
    }

    const workerReportIds = await reportRepository.listIdsForCreator(user.id);
    return activityRepository.list(
      {
        action: filter.action,
        actorIdsScope: [user.id],
        reportIdsScope: workerReportIds,
      },
      page,
      limit
    );
  },

  async listReportActivities(
    user: { id: string; role: UserRole },
    reportId: string,
    page: number,
    limit: number
  ) {
    const report = await reportRepository.findById(reportId);
    if (!report) {
      throw notFound('Report not found');
    }

    if (user.role === 'FIELD_WORKER' && report.createdById !== user.id) {
      throw forbidden('You can only view activity for your own reports');
    }

    if (user.role === 'COORDINATOR') {
      if (report.status === 'Draft') {
        throw forbidden('Draft reports are private to their creator');
      }
      const teamIds = await userRepository.findTeamWorkerIds(user.id);
      if (report.assignedToId !== user.id && !teamIds.includes(report.createdById)) {
        throw forbidden('You can only view activity for reports in your team');
      }
    }

    return activityRepository.list({ reportId }, page, limit);
  },
};
