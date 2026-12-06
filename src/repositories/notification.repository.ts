import { and, count, desc, eq, type SQL } from 'drizzle-orm';
import { getDb, type DbExecutor } from '../config/db.js';
import type { NotificationType } from '../constants/domain.js';
import { serializeNotification } from '../db/serializers.js';
import { notifications, type NotificationRow } from '../db/schema.js';

export const notificationRepository = {
  async create(
    data: {
      recipientId: string;
      reportId?: string | null;
      actorId?: string | null;
      type: NotificationType;
      title: string;
      message: string;
    },
    executor: DbExecutor = getDb()
  ): Promise<NotificationRow> {
    const [created] = await executor
      .insert(notifications)
      .values({
        recipientId: data.recipientId,
        reportId: data.reportId ?? null,
        actorId: data.actorId ?? null,
        type: data.type,
        title: data.title,
        message: data.message,
      })
      .returning();
    return created;
  },

  async listForUser(
    recipientId: string,
    unreadOnly: boolean,
    page: number,
    limit: number,
    executor: DbExecutor = getDb()
  ) {
    const conditions: SQL[] = [eq(notifications.recipientId, recipientId)];
    if (unreadOnly) conditions.push(eq(notifications.isRead, false));
    const whereClause = and(...conditions);
    const offset = (page - 1) * limit;

    const [rows, totalRows, unreadRows] = await Promise.all([
      executor
        .select()
        .from(notifications)
        .where(whereClause)
        .orderBy(desc(notifications.createdAt))
        .limit(limit)
        .offset(offset),
      executor.select({ value: count() }).from(notifications).where(whereClause),
      executor
        .select({ value: count() })
        .from(notifications)
        .where(and(eq(notifications.recipientId, recipientId), eq(notifications.isRead, false))),
    ]);

    const total = Number(totalRows[0]?.value ?? 0);
    const unreadCount = Number(unreadRows[0]?.value ?? 0);

    return {
      items: rows.map(serializeNotification),
      total,
      unreadCount,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  },

  async markRead(
    recipientId: string,
    notificationId: string,
    executor: DbExecutor = getDb()
  ) {
    const [updated] = await executor
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(
        and(eq(notifications.id, notificationId), eq(notifications.recipientId, recipientId))
      )
      .returning();
    return updated ? serializeNotification(updated) : null;
  },

  async markAllRead(recipientId: string, executor: DbExecutor = getDb()): Promise<number> {
    const updated = await executor
      .update(notifications)
      .set({ isRead: true, readAt: new Date() })
      .where(and(eq(notifications.recipientId, recipientId), eq(notifications.isRead, false)))
      .returning({ id: notifications.id });
    return updated.length;
  },
};
