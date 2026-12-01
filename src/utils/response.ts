import type { Response } from 'express';

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  message?: string;
  meta?: Record<string, unknown>;
}

export interface ApiErrorResponse {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export function sendSuccess<T>(
  res: Response,
  data: T,
  statusCode = 200,
  message?: string,
  meta?: Record<string, unknown>
): void {
  const payload: ApiSuccessResponse<T> = { success: true, data };
  if (message) payload.message = message;
  if (meta) payload.meta = meta;
  res.status(statusCode).json(payload);
}
