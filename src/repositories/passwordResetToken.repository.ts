import { and, eq, isNull } from 'drizzle-orm';
import { getDb, type DbExecutor } from '../config/db.js';
import { passwordResetTokens, type PasswordResetTokenRow } from '../db/schema.js';

export const passwordResetTokenRepository = {
  async invalidateUnusedForUser(
    userId: string,
    usedAt: Date = new Date(),
    executor: DbExecutor = getDb()
  ): Promise<void> {
    await executor
      .update(passwordResetTokens)
      .set({ usedAt })
      .where(and(eq(passwordResetTokens.userId, userId), isNull(passwordResetTokens.usedAt)));
  },

  async create(
    data: {
      userId: string;
      tokenHash: string;
      expiresAt: Date;
    },
    executor: DbExecutor = getDb()
  ): Promise<PasswordResetTokenRow> {
    const [created] = await executor
      .insert(passwordResetTokens)
      .values({
        userId: data.userId,
        tokenHash: data.tokenHash,
        expiresAt: data.expiresAt,
      })
      .returning();
    return created;
  },

  async findByTokenHash(
    tokenHash: string,
    executor: DbExecutor = getDb()
  ): Promise<PasswordResetTokenRow | null> {
    const rows = await executor
      .select()
      .from(passwordResetTokens)
      .where(eq(passwordResetTokens.tokenHash, tokenHash))
      .limit(1);
    return rows[0] ?? null;
  },

  async markUsed(
    id: string,
    usedAt: Date = new Date(),
    executor: DbExecutor = getDb()
  ): Promise<void> {
    await executor
      .update(passwordResetTokens)
      .set({ usedAt })
      .where(eq(passwordResetTokens.id, id));
  },
};
