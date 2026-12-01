import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, ShieldAlert } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { FadeSlideUp } from '../../components/ui/MotionPrimitives';
import { useAuth } from '../../context/AuthContext';
import { getHomePathForRole } from '../../routes/ProtectedRoute';
import { getApiErrorMessage } from '../../services/api';
import {
  changePasswordFormSchema,
  type ChangePasswordFormValues,
} from '../../validation/schemas';

export function ChangeInitialPasswordPage() {
  const { user, changePassword, logout } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
  });

  if (!user) return null;

  const onSubmit = async (values: ChangePasswordFormValues) => {
    setServerError(null);
    try {
      const updated = await changePassword(values.currentPassword, values.newPassword);
      navigate(getHomePathForRole(updated.role), { replace: true });
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'Failed to change initial password'));
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950 sm:px-6 lg:px-8">
      <FadeSlideUp className="mx-auto w-full max-w-md">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Initial Administrator Password Change Required</p>
              <p className="mt-0.5">
                For security, you must replace the bootstrapped initial password before accessing
                administrative controls.
              </p>
            </div>
          </div>

          {serverError && (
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
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Current initial password
              </label>
              <input
                type="password"
                {...register('currentPassword')}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.currentPassword && (
                <p className="mt-1 text-xs text-rose-600">{errors.currentPassword.message}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                New strong password
              </label>
              <input
                type="password"
                {...register('newPassword')}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.newPassword && (
                <p className="mt-1 text-xs text-rose-600">{errors.newPassword.message}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Confirm new password
              </label>
              <input
                type="password"
                {...register('confirmPassword')}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.confirmPassword && (
                <p className="mt-1 text-xs text-rose-600">{errors.confirmPassword.message}</p>
              )}
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => logout()}
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                Sign out
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {isSubmitting ? 'Updating...' : 'Update Password & Continue'}
              </button>
            </div>
          </form>
        </div>
      </FadeSlideUp>
    </div>
  );
}
