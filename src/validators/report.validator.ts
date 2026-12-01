import { z } from 'zod';
import {
  REPORT_CATEGORIES,
  REPORT_PRIORITIES,
  REPORT_STATUSES,
} from '../constants/domain.js';

const objectIdRegex = /^[a-f\d]{24}$/i;

const photoDataUrlSchema = z
  .string()
  .max(450000, 'Compressed photo must be under 450KB')
  .refine((val) => val.startsWith('data:image/'), 'Attachment must be a valid image data URL');

export const createReportSchema = z.object({
  localId: z.string().uuid('localId must be a valid UUID').optional(),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160).optional(),
  category: z.enum(REPORT_CATEGORIES),
  description: z.string().trim().min(5, 'Description must be at least 5 characters').max(3000),
  location: z.string().trim().min(2, 'Location is required').max(300),
  priority: z.enum(REPORT_PRIORITIES).default('Medium'),
  status: z.enum(['Draft', 'Submitted']).default('Draft'),
  photoDataUrl: photoDataUrlSchema.optional(),
  photoName: z.string().trim().max(180).optional(),
  reportedAt: z.coerce.date().optional(),
});

export const updateReportSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  category: z.enum(REPORT_CATEGORIES).optional(),
  description: z.string().trim().min(5).max(3000).optional(),
  location: z.string().trim().min(2).max(300).optional(),
  priority: z.enum(REPORT_PRIORITIES).optional(),
  photoDataUrl: photoDataUrlSchema.optional(),
  photoName: z.string().trim().max(180).optional(),
  reportedAt: z.coerce.date().optional(),
  version: z.coerce.number().int().min(1).optional(),
  resubmit: z.boolean().optional(),
  correctionNote: z.string().trim().max(500).optional(),
});

export const updateReportStatusSchema = z
  .object({
    status: z.enum(REPORT_STATUSES),
    assignedTo: z.string().regex(objectIdRegex, 'Invalid coordinator ID').optional(),
    reason: z.string().trim().max(500).optional(),
    version: z.coerce.number().int().min(1).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.status === 'Rejected' && (!data.reason || data.reason.trim().length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A rejection reason of at least 3 characters is required',
        path: ['reason'],
      });
    }
    if (data.status === 'Reopened' && (!data.reason || data.reason.trim().length < 3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'A reopening reason of at least 3 characters is required',
        path: ['reason'],
      });
    }
    if (data.status === 'Assigned' && !data.assignedTo) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'assignedTo coordinator ID is required when assigning a report',
        path: ['assignedTo'],
      });
    }
  });

export const listReportsQuerySchema = z.object({
  status: z.enum(REPORT_STATUSES).optional(),
  category: z.enum(REPORT_CATEGORIES).optional(),
  priority: z.enum(REPORT_PRIORITIES).optional(),
  assignedTo: z.string().regex(objectIdRegex).optional(),
  createdBy: z.string().regex(objectIdRegex).optional(),
  search: z.string().trim().max(150).optional(),
  sortBy: z.enum(['createdAt', 'updatedAt', 'reportedAt', 'priority']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
