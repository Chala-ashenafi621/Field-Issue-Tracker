import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { UserRole } from '../types';

export function getHomePathForRole(role: UserRole): string {
  switch (role) {
    case 'ADMIN':
      return '/admin';
    case 'COORDINATOR':
      return '/coordinator';
    case 'FIELD_WORKER':
    default:
      return '/worker';
  }
}

export function ProtectedRoute({
  children,
  allowedRoles,
  allowPasswordChangePending = false,
}: {
  children: ReactNode;
  allowedRoles?: UserRole[];
  allowPasswordChangePending?: boolean;
}) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-brand-600 border-t-transparent" />
          <p className="text-sm text-slate-600 dark:text-slate-400">Verifying session...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (user.accountStatus !== 'APPROVED') {
    return <Navigate to="/login" replace />;
  }

  if (user.mustChangePassword && !allowPasswordChangePending) {
    return <Navigate to="/change-initial-password" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/unauthorized" replace />;
  }

  return <>{children}</>;
}
