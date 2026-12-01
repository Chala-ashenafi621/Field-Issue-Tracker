import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  Clock,
  Eye,
  EyeOff,
  HardDrive,
  Lock,
  Mail,
  ShieldAlert,
} from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ConnectivityBadge } from '../../components/common/ConnectivityBadge';
import { AccountStatusBadge } from '../../components/ui/Badge';
import { FadeSlideUp } from '../../components/ui/MotionPrimitives';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { getHomePathForRole } from '../../routes/ProtectedRoute';
import { getApiErrorMessage, getApiErrorMeta } from '../../services/api';
import type { AccountStatus } from '../../types';
import { loginFormSchema, type LoginFormValues } from '../../validation/schemas';

export function LoginPage() {
  const { user, login } = useAuth();
  const { connectivity } = useSync();
  const navigate = useNavigate();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [accountFeedback, setAccountFeedback] = useState<{
    status: AccountStatus;
    reason?: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginFormSchema),
    defaultValues: {
      rememberMe: true,
    },
  });

  if (user) {
    if (user.mustChangePassword) {
      return <Navigate to="/change-initial-password" replace />;
    }
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    setAccountFeedback(null);
    try {
      const authenticated = await login(values.email, values.password, values.rememberMe);
      if (authenticated.mustChangePassword) {
        navigate('/change-initial-password', { replace: true });
      } else {
        navigate(getHomePathForRole(authenticated.role), { replace: true });
      }
    } catch (err) {
      const meta = getApiErrorMeta(err);
      if (meta.accountStatus) {
        setAccountFeedback({
          status: meta.accountStatus,
          reason: meta.rejectionReason,
        });
      }
      setServerError(getApiErrorMessage(err, 'Unable to sign in. Check your credentials.'));
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950 sm:px-6 lg:px-8">
      <FadeSlideUp className="mx-auto w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-navy-900 via-brand-600 to-indigo-600 font-bold text-white shadow-sm">
              FT
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white">FieldTrack</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Offline Field Issue Tracker
              </p>
            </div>
          </Link>
          <ConnectivityBadge />
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-white">Sign in</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Access your Field Worker, Coordinator, or Administrator workspace.
          </p>

          {connectivity !== 'online' && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
              <HardDrive className="mt-0.5 h-4 w-4 shrink-0" />
              <p>
                Backend server is currently unreachable. Fresh sign-in requires connectivity;
                previously authenticated devices automatically restore their cached offline session.
              </p>
            </div>
          )}

          {accountFeedback && (
            <div
              role="status"
              className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  {accountFeedback.status === 'PENDING_APPROVAL' ? (
                    <Clock className="h-4 w-4" />
                  ) : (
                    <ShieldAlert className="h-4 w-4" />
                  )}
                  Account Status
                </span>
                <AccountStatusBadge status={accountFeedback.status} />
              </div>
              <p className="mt-2 leading-relaxed">{serverError}</p>
              {accountFeedback.reason && (
                <p className="mt-1 font-medium">Reason: {accountFeedback.reason}</p>
              )}
            </div>
          )}

          {serverError && !accountFeedback && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{serverError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
            <div>
              <label
                htmlFor="email"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Email address
              </label>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@organization.org"
                  {...register('email')}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-brand-600 hover:underline dark:text-blue-400"
                >
                  Forgot Password?
                </Link>
              </div>
              <div className="relative mt-1.5">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  {...register('password')}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-10 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2 rounded p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.password.message}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between">
              <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  {...register('rememberMe')}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <span>Remember me for 7 days (HTTP-only session)</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-500/40 disabled:opacity-60"
            >
              {isSubmitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <div className="mt-6 space-y-2 border-t border-slate-200 pt-5 text-center text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
            <p>Need to register a new account?</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to="/register/worker"
                className="font-semibold text-brand-600 hover:underline dark:text-blue-400"
              >
                Field Worker Registration
              </Link>
              <span>•</span>
              <Link
                to="/register/coordinator"
                className="font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
              >
                Coordinator Registration
              </Link>
            </div>
          </div>
        </div>
      </FadeSlideUp>
    </div>
  );
}
