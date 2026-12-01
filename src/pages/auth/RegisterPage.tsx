import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, Clock, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate } from 'react-router-dom';
import { AccountStatusBadge } from '../../components/ui/Badge';
import { FadeSlideUp } from '../../components/ui/MotionPrimitives';
import { useAuth } from '../../context/AuthContext';
import { getHomePathForRole } from '../../routes/ProtectedRoute';
import { authApi, getApiErrorMessage } from '../../services/api';
import type { ApprovedCoordinatorOption, UserProfile } from '../../types';
import { registerFormSchema, type RegisterFormValues } from '../../validation/schemas';

export function RegisterPage({
  defaultRole = 'FIELD_WORKER',
}: {
  defaultRole?: 'FIELD_WORKER' | 'COORDINATOR';
}) {
  const { user, register: registerAccount } = useAuth();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [coordinators, setCoordinators] = useState<ApprovedCoordinatorOption[]>([]);
  const [submittedUser, setSubmittedUser] = useState<UserProfile | null>(null);

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerFormSchema),
    defaultValues: {
      role: defaultRole,
      assignedCoordinatorId: '',
    },
  });

  useEffect(() => {
    setValue('role', defaultRole);
  }, [defaultRole, setValue]);

  const selectedRole = watch('role');

  useEffect(() => {
    authApi
      .listApprovedCoordinators()
      .then(setCoordinators)
      .catch(() => setCoordinators([]));
  }, []);

  if (user) {
    return <Navigate to={getHomePathForRole(user.role)} replace />;
  }

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const result = await registerAccount({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        role: values.role,
        assignedCoordinatorId:
          values.role === 'FIELD_WORKER' ? values.assignedCoordinatorId : undefined,
      });
      setSubmittedUser(result.user);
    } catch (err) {
      setServerError(getApiErrorMessage(err, 'Registration failed.'));
    }
  };

  if (submittedUser) {
    return (
      <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950 sm:px-6 lg:px-8">
        <FadeSlideUp className="mx-auto w-full max-w-md">
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              <Clock className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-slate-900 dark:text-white">
              Registration Submitted
            </h1>
            <div className="mt-2 flex justify-center">
              <AccountStatusBadge status={submittedUser.accountStatus} />
            </div>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
              {submittedUser.role === 'COORDINATOR'
                ? 'Your Coordinator registration is awaiting Administrator approval. You will be able to sign in and manage your team once approved.'
                : 'Your Field Worker account has been linked to your selected Coordinator and is awaiting approval by your Coordinator or an Administrator.'}
            </p>
            <div className="mt-6 flex items-center justify-center gap-3 rounded-lg bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>Account email: {submittedUser.email}</span>
            </div>
            <Link
              to="/login"
              className="mt-6 inline-flex w-full justify-center rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
            >
              Return to Sign In
            </Link>
          </div>
        </FadeSlideUp>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950 sm:px-6 lg:px-8">
      <FadeSlideUp className="mx-auto w-full max-w-md">
        <div className="mb-5 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-navy-900 via-brand-600 to-indigo-600 font-bold text-white">
              FT
            </div>
            <span className="text-base font-bold text-slate-900 dark:text-white">FieldTrack</span>
          </Link>
          <div className="flex gap-2 text-xs">
            <Link
              to="/register/worker"
              className={`rounded-lg px-2.5 py-1 font-medium ${
                selectedRole === 'FIELD_WORKER'
                  ? 'bg-brand-50 text-brand-700 dark:bg-blue-950 dark:text-blue-300'
                  : 'text-slate-500'
              }`}
            >
              Worker
            </Link>
            <Link
              to="/register/coordinator"
              className={`rounded-lg px-2.5 py-1 font-medium ${
                selectedRole === 'COORDINATOR'
                  ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                  : 'text-slate-500'
              }`}
            >
              Coordinator
            </Link>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-8">
          <h1 className="text-xl font-semibold text-slate-900 dark:text-white">
            {selectedRole === 'COORDINATOR'
              ? 'Coordinator Registration'
              : 'Field Worker Registration'}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Accounts start in Pending Approval status until reviewed in the approval hierarchy.
          </p>

          <div className="mt-4 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-300">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <p>
              <strong>Approval Hierarchy:</strong> Coordinators are approved by an Administrator.
              Field Workers must select an approved Coordinator and await approval. Administrator
              registration is disabled publicly.
            </p>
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

          <form onSubmit={handleSubmit(onSubmit)} className="mt-5 space-y-4" noValidate>
            <div>
              <label
                htmlFor="regRole"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Account Role
              </label>
              <select
                id="regRole"
                {...register('role')}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="FIELD_WORKER">Field Worker</option>
                <option value="COORDINATOR">Coordinator</option>
              </select>
            </div>

            {selectedRole === 'FIELD_WORKER' && (
              <div>
                <label
                  htmlFor="assignedCoordinatorId"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300"
                >
                  Assigned Coordinator
                </label>
                <select
                  id="assignedCoordinatorId"
                  {...register('assignedCoordinatorId')}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                >
                  <option value="">Select an approved Coordinator...</option>
                  {coordinators.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.fullName}
                    </option>
                  ))}
                </select>
                {coordinators.length === 0 && (
                  <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                    No approved Coordinators available yet. Ask an Administrator to approve a
                    Coordinator first.
                  </p>
                )}
                {errors.assignedCoordinatorId && (
                  <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                    {errors.assignedCoordinatorId.message}
                  </p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="fullName"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Full name
              </label>
              <input
                id="fullName"
                type="text"
                {...register('fullName')}
                placeholder="Amina Hassan"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {errors.fullName && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.fullName.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="regEmail"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Email address
              </label>
              <input
                id="regEmail"
                type="email"
                {...register('email')}
                placeholder="amina@organization.org"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {errors.email && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="regPassword"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="regPassword"
                  type={showPassword ? 'text' : 'password'}
                  {...register('password')}
                  placeholder="Min 8 chars, upper, lower & number"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 pr-10 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-2 rounded p-1 text-slate-400 hover:text-slate-600"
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

            <div>
              <label
                htmlFor="confirmPassword"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300"
              >
                Confirm password
              </label>
              <input
                id="confirmPassword"
                type={showPassword ? 'text' : 'password'}
                {...register('confirmPassword')}
                placeholder="Re-enter password"
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {errors.confirmPassword && (
                <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
            >
              {isSubmitting ? 'Submitting registration...' : 'Register Account'}
            </button>
          </form>

          <div className="mt-6 border-t border-slate-200 pt-4 text-center text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
            Already approved?{' '}
            <Link to="/login" className="font-semibold text-brand-600 hover:underline dark:text-blue-400">
              Sign in
            </Link>
          </div>
        </div>
      </FadeSlideUp>
    </div>
  );
}
