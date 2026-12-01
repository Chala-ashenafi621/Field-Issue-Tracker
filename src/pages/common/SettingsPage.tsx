import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, CheckCircle2, HardDrive, KeyRound, Moon, RefreshCw, Sun } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { useTheme } from '../../context/ThemeContext';
import { db } from '../../database/db';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { getApiErrorMessage } from '../../services/api';
import {
  changePasswordFormSchema,
  type ChangePasswordFormValues,
} from '../../validation/schemas';

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { changePassword } = useAuth();
  const { connectivity, triggerSync, isSyncing } = useSync();
  const [cacheMessage, setCacheMessage] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordFormSchema),
  });

  const handleClearSyncedCache = async () => {
    const synced = await db.reports.where('syncStatus').equals('SYNCED').toArray();
    await db.reports.bulkDelete(synced.map((s) => s.localId));
    setCacheMessage(
      `Cleared ${synced.length} already-synchronized cached report(s) from IndexedDB. Pending/failed unsynced reports were preserved.`
    );
  };

  const onChangePassword = async (values: ChangePasswordFormValues) => {
    setPwError(null);
    setPwSuccess(null);
    try {
      await changePassword(values.currentPassword, values.newPassword);
      setPwSuccess('Password updated successfully. Older sessions were invalidated.');
      reset();
    } catch (err) {
      setPwError(getApiErrorMessage(err, 'Unable to change password'));
    }
  };

  return (
    <DashboardLayout title="Account & Application Settings">
      <div className="mx-auto max-w-2xl space-y-6">
        {/* Change Password */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-brand-600" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Change Password
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Update your password securely (requires active backend connection).
          </p>

          {pwSuccess && (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>{pwSuccess}</span>
            </div>
          )}
          {pwError && (
            <div className="mt-3 flex items-center gap-2 rounded-lg bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-950/50 dark:text-rose-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{pwError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onChangePassword)} className="mt-4 space-y-3" noValidate>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                Current Password
              </label>
              <input
                type="password"
                {...register('currentPassword')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {errors.currentPassword && (
                <p className="mt-1 text-xs text-rose-600">{errors.currentPassword.message}</p>
              )}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  New Password
                </label>
                <input
                  type="password"
                  {...register('newPassword')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                {errors.newPassword && (
                  <p className="mt-1 text-xs text-rose-600">{errors.newPassword.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  {...register('confirmPassword')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                {errors.confirmPassword && (
                  <p className="mt-1 text-xs text-rose-600">{errors.confirmPassword.message}</p>
                )}
              </div>
            </div>
            <button
              type="submit"
              disabled={isSubmitting || connectivity !== 'online'}
              className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
            >
              {isSubmitting ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        </div>

        {/* Appearance */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">Appearance</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Choose Light or Dark theme for indoor or field visibility.
          </p>
          <div className="mt-4 flex gap-3">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium ${
                theme === 'light'
                  ? 'border-brand-600 bg-brand-50 text-brand-700'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              <Sun className="h-4 w-4" />
              Light Mode
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium ${
                theme === 'dark'
                  ? 'border-brand-600 bg-brand-950/60 text-blue-300'
                  : 'border-slate-300 dark:border-slate-700'
              }`}
            >
              <Moon className="h-4 w-4" />
              Dark Mode
            </button>
          </div>
        </div>

        {/* Offline Storage */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Offline Storage & Sync Controls
          </h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage IndexedDB cached data safely without losing unsynchronized field reports.
          </p>

          {cacheMessage && (
            <p className="mt-3 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
              {cacheMessage}
            </p>
          )}

          <div className="mt-4 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={connectivity !== 'online' || isSyncing}
              onClick={() => triggerSync()}
              className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
              Force Synchronization
            </button>
            <button
              type="button"
              onClick={handleClearSyncedCache}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <HardDrive className="h-4 w-4" />
              Prune Synced Local Cache
            </button>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
