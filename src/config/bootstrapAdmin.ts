import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { activityService } from '../services/activity.service.js';

export async function bootstrapInitialAdmin(): Promise<void> {
  const existingAdmins = await User.countDocuments({ role: 'ADMIN' }).exec();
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

  const admin = await User.create({
    fullName: env.adminName || 'System Administrator',
    email,
    passwordHash,
    role: 'ADMIN',
    accountStatus: 'APPROVED',
    mustChangePassword: true,
    approvalDate: now,
    accountStatusHistory: [
      {
        previousStatus: null,
        newStatus: 'APPROVED',
        reason: 'Initial Administrator bootstrapped from environment configuration',
        changedAt: now,
      },
    ],
  });

  await activityService.record({
    actorId: admin._id,
    actorRole: 'ADMIN',
    action: 'INITIAL_ADMIN_BOOTSTRAPPED',
    description: `Initial Administrator (${admin.email}) bootstrapped and flagged for mandatory password change`,
  });

  console.log(`Initial Administrator bootstrapped: ${admin.email}`);
}
