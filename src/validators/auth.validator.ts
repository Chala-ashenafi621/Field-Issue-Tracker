import { z } from 'zod';

const objectIdRegex = /^[a-f\d]{24}$/i;

const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128)
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter')
  .regex(/[0-9]/, 'Password must include at least one number');

export const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Valid email address is required').max(254),
    password: strongPasswordSchema,
    role: z.enum(['FIELD_WORKER', 'COORDINATOR']).default('FIELD_WORKER'),
    assignedCoordinatorId: z
      .string()
      .regex(objectIdRegex, 'Please select a valid approved Coordinator')
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'FIELD_WORKER' && !data.assignedCoordinatorId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Field Workers must select an approved Coordinator during registration',
        path: ['assignedCoordinatorId'],
      });
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(true),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().min(20, 'Invalid password reset token'),
  password: strongPasswordSchema,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: strongPasswordSchema,
});
