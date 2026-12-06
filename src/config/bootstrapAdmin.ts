import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { withTransaction } from '../config/db.js';
import { userRepository } from '../repositories/user.repository.js';
import { activityService } from '../services/activity.service.js';

export async function bootstrapInitialAdmin(): Promise<void> {
  const existingAdmins = await userRepository.countByRole('ADMIN');
  if (existingAdmins > 0) {
    return;
  }

  const email = env.adminEmail.trim().toLowerCase();
  const initialPassword = env.adminInitialPassword;
  if (!email || !initialPassword) {
    return;
  }

  const passwordHash = await bcrypt.hash(initialPassword, 12);
  const now = new Date();

  const admin = await withTransaction(async (tx) => {
    const created = await userRepository.create(
      {
        fullName: env.adminName || 'System Administrator',
        email,
        passwordHash,
        role: 'ADMIN',
        accountStatus: 'APPROVED',
        mustChangePassword: true,
        approvalDate: now,
        statusHistoryEntry: {
          previousStatus: null,
          newStatus: 'APPROVED',
          reason: 'Initial Administrator bootstrapped from environment configuration',
          changedAt: now,
        },
      },
      tx
    );

    await activityService.record(
      {
        actorId: created.id,
        actorRole: 'ADMIN',
        action: 'INITIAL_ADMIN_BOOTSTRAPPED',
        description: `Initial Administrator (${created.email}) bootstrapped and flagged for mandatory password change`,
      },
      tx
    );

    return created;
  });

  console.log(`Initial Administrator bootstrapped: ${admin.email}`);
}
