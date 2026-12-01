import type { NextFunction, Request, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { badRequest } from '../utils/errors.js';
import { sanitizeObject } from '../utils/sanitize.js';

type Target = 'body' | 'query' | 'params';

export function validate(schema: ZodTypeAny, target: Target = 'body') {
  return (req: Request, res: Response, next: NextFunction): void => {
    const raw = sanitizeObject(req[target]);
    const result = schema.safeParse(raw);
    if (!result.success) {
      const details = result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      }));
      next(badRequest('Validation failed', details, 'VALIDATION_ERROR'));
      return;
    }

    if (target === 'query') {
      res.locals.validatedQuery = result.data;
    } else {
      req[target] = result.data;
    }
    next();
  };
}

export function validateObjectIdParam(paramName = 'id') {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const raw = req.params[paramName];
    const val = Array.isArray(raw) ? raw[0] : raw;
    if (!val || !/^[a-f\d]{24}$/i.test(val)) {
      next(badRequest(`Invalid ${paramName} parameter`, undefined, 'INVALID_ID'));
      return;
    }
    next();
  };
}
