import { z } from 'zod';
import { ACCOUNT_STATUSES, ROLES } from '../constants/domain.js';

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
    .regex(/[a-z]/, 'Password must include at least one lowercase letter')
    .regex(/[0-9]/, 'Password must include at least one number'),
  role: z.enum(ROLES),
  accountStatus: z.enum(ACCOUNT_STATUSES).optional().default('APPROVED'),
  assignedCoordinatorId: z.string().uuid('Invalid coordinator ID').optional(),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().max(254).optional(),
});

export const updateUserStatusSchema = z
  .object({
    accountStatus: z.enum(ACCOUNT_STATUSES),
    reason: z.string().trim().max(500).optional(),
  })
  .superRefine((data, ctx) => {
    if (
      (data.accountStatus === 'REJECTED' || data.accountStatus === 'SUSPENDED') &&
      (!data.reason || data.reason.trim().length < 3)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `A reason of at least 3 characters is required when setting status to ${data.accountStatus}`,
        path: ['reason'],
      });
    }
  });

export const updateUserRoleSchema = z.object({
  role: z.enum(ROLES),
});

export const assignCoordinatorSchema = z.object({
  coordinatorId: z.string().uuid('Valid Coordinator ID is required'),
  reason: z.string().trim().max(500).optional(),
});

export const listUsersQuerySchema = z.object({
  role: z.enum(ROLES).optional(),
  accountStatus: z.enum(ACCOUNT_STATUSES).optional(),
  assignedCoordinator: z.string().uuid().optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
