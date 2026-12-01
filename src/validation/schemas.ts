import { z } from 'zod';
import { REPORT_CATEGORIES, REPORT_PRIORITIES, ROLES } from '../types';

export const loginFormSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const registerFormSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name must be at least 2 characters').max(120),
    email: z.string().trim().email('Please enter a valid email address').max(254),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Include at least one uppercase letter')
      .regex(/[a-z]/, 'Include at least one lowercase letter')
      .regex(/[0-9]/, 'Include at least one number'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export const reportFormSchema = z.object({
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
  password: z
    .string()
    .min(8, 'Minimum 8 characters')
    .regex(/[A-Z]/, 'Include uppercase letter')
    .regex(/[a-z]/, 'Include lowercase letter')
    .regex(/[0-9]/, 'Include number'),
  role: z.enum(ROLES),
});

export type LoginFormValues = z.infer<typeof loginFormSchema>;
export type RegisterFormValues = z.infer<typeof registerFormSchema>;
export type ReportFormValues = z.infer<typeof reportFormSchema>;
export type CreateUserFormValues = z.infer<typeof createUserFormSchema>;
