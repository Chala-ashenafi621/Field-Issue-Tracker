import { getDb, type DbExecutor } from '../config/db.js';
import type { NotificationType } from '../constants/domain.js';
import { notificationRepository } from '../repositories/notification.repository.js';
import { notFound } from '../utils/errors.js';

export const notificationService = {
  async create(
    input: {
      recipientId: string;
      reportId?: string | null;
      actorId?: string | null;
      type: NotificationType;
      title: string;
      message: string;
    },
    executor: DbExecutor = getDb()
  ) {
    return notificationRepository.create(input, executor);
  },

  async listForUser(userId: string, unreadOnly: boolean, page: number, limit: number) {
    return notificationRepository.listForUser(userId, unreadOnly, page, limit);
  },

  async markRead(userId: string, notificationId: string) {
    const updated = await notificationRepository.markRead(userId, notificationId);
    if (!updated) {
      throw notFound('Notification not found');
    }
    return updated;
  },

  async markAllRead(userId: string) {
    const updatedCount = await notificationRepository.markAllRead(userId);
    return { updatedCount };
  },
};
