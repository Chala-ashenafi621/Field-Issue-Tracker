import { z } from 'zod';
import {
  REPORT_CATEGORIES,
  REPORT_PRIORITIES,
  REPORT_STATUSES,
} from '../constants/domain.js';

export const syncReportItemSchema = z.object({
  localId: z.string().uuid('localId must be a valid UUID'),
  operation: z.enum(['CREATE', 'UPDATE', 'SUBMIT', 'RESUBMIT']).default('CREATE'),
  title: z.string().trim().min(3).max(160).optional(),
  category: z.enum(REPORT_CATEGORIES),
  description: z.string().trim().min(5).max(3000),
  location: z.string().trim().min(2).max(300),
  priority: z.enum(REPORT_PRIORITIES),
  status: z.enum(REPORT_STATUSES).default('Submitted'),
  photoDataUrl: z
    .string()
    .max(450000)
    .refine((val) => val.startsWith('data:image/'), 'Invalid image attachment')
    .optional(),
  photoName: z.string().trim().max(180).optional(),
  reportedAt: z.coerce.date(),
  baseVersion: z.coerce.number().int().min(0).optional(),
  clientUpdatedAt: z.coerce.date().optional(),
  correctionNote: z.string().trim().max(500).optional(),
  attemptCount: z.coerce.number().int().min(1).default(1),
});

export const syncReportsBatchSchema = z.object({
  reports: z.array(syncReportItemSchema).min(1).max(50),
});

export const listSyncLogsQuerySchema = z.object({
  result: z.enum(['SUCCESS', 'FAILED', 'CONFLICT', 'DUPLICATE_IDEMPOTENT']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});
