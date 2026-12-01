import type { UserRole } from '../constants/domain.js';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        fullName: string;
        role: UserRole;
        mustChangePassword: boolean;
      };
    }
  }
}
export {};
