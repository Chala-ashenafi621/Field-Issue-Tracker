import { Shield, UserCircle } from 'lucide-react';
import { RoleBadge } from '../../components/ui/Badge';
import { useAuth } from '../../context/AuthContext';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { formatDateTime } from '../../utils/format';

export function ProfilePage() {
  const { user, isOfflineSession, offlineSessionExpiresAt } = useAuth();
  if (!user) return null;

  return (
    <DashboardLayout title="My Profile">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-navy-900 text-white">
              <UserCircle className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">{user.fullName}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">{user.email}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <RoleBadge role={user.role} />
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                  {user.accountStatus}
                </span>
              </div>
            </div>
          </div>

          <dl className="mt-6 grid gap-4 border-t border-slate-200 pt-5 text-sm dark:border-slate-800 sm:grid-cols-2">
            <div>
              <dt className="text-xs text-slate-500">Account ID</dt>
              <dd className="mt-0.5 font-mono text-xs">{user._id}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Last Online Login</dt>
              <dd className="mt-0.5">{formatDateTime(user.lastLoginAt)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Session Mode</dt>
              <dd className="mt-0.5">
                {isOfflineSession ? 'Device-Cached Offline Session' : 'Server-Verified Session'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Offline Session Policy Expiry</dt>
              <dd className="mt-0.5">{formatDateTime(offlineSessionExpiresAt)}</dd>
            </div>
          </dl>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-xs text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-300">
          <Shield className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Role changes and account status updates are strictly controlled by Administrators and
            enforced on the backend API. Offline access only caches minimal profile metadata for
            continuing field work within the configured TTL.
          </p>
        </div>
      </div>
    </DashboardLayout>
  );
}
