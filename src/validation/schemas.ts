import { z } from 'zod';
import { REPORT_CATEGORIES, REPORT_PRIORITIES, ROLES } from '../types';

const strongPassword = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .regex(/[A-Z]/, 'Include at least one uppercase letter')
  .regex(/[a-z]/, 'Include at least one lowercase letter')
  .regex(/[0-9]/, 'Include at least one number');

export const loginFormSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional().default(true),
});

export const registerFormSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Please enter a valid email address').max(254),
    role: z.enum(['FIELD_WORKER', 'COORDINATOR']),
    assignedCoordinatorId: z.string().optional(),
    password: strongPassword,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  })
  .superRefine((data, ctx) => {
    if (data.role === 'FIELD_WORKER' && (!data.assignedCoordinatorId || data.assignedCoordinatorId.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Please select an approved Coordinator for your team',
        path: ['assignedCoordinatorId'],
      });
    }
  });

export const forgotPasswordFormSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
});

export const resetPasswordFormSchema = z
  .object({
    password: strongPassword,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const changePasswordFormSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: strongPassword,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const reportFormSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, 'Report title must be at least 3 characters')
    .max(160, 'Title cannot exceed 160 characters'),
  category: z.enum(REPORT_CATEGORIES),
  description: z
    .string()
    .trim()
    .min(5, 'Description must be at least 5 characters')
    .max(3000, 'Description cannot exceed 3000 characters'),
  location: z
    .string()
    .trim()
    .min(2, 'Location is required')
    .max(300, 'Location cannot exceed 300 characters'),
  priority: z.enum(REPORT_PRIORITIES),
  reportedAt: z.string().min(1, 'Date and time is required'),
  correctionNote: z.string().trim().max(500).optional(),
});

export const createUserFormSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email is required').max(254),
  password: strongPassword,
  role: z.enum(ROLES),
  assignedCoordinatorId: z.string().optional(),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
export type RegisterFormValues = z.infer<typeof registerFormSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordFormSchema>;
export type ResetPasswordFormValues = z.infer<typeof resetPasswordFormSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordFormSchema>;
export type ReportFormValues = z.infer<typeof reportFormSchema>;
export type CreateUserFormValues = z.infer<typeof createUserFormSchema>;
