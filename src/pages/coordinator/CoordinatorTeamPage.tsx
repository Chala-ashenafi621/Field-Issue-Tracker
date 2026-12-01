import { AlertCircle, Ban, CheckCircle2, Search, UserCheck, Users, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { AccountStatusBadge } from '../../components/ui/Badge';
import { EmptyState } from '../../components/ui/EmptyState';
import { useSync } from '../../context/SyncContext';
import { useDebounce } from '../../hooks/useDebounce';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { getApiErrorMessage, usersApi } from '../../services/api';
import { ACCOUNT_STATUSES, type AccountStatus, type UserProfile } from '../../types';
import { formatDateTime } from '../../utils/format';

export function CoordinatorTeamPage({
  initialStatusFilter = 'ALL',
  title = 'My Assigned Field Workers',
}: {
  initialStatusFilter?: AccountStatus | 'ALL';
  title?: string;
}) {
  const { connectivity } = useSync();
  const [workers, setWorkers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AccountStatus | 'ALL'>(initialStatusFilter);
  const debouncedSearch = useDebounce(search, 250);
  const [error, setError] = useState<string | null>(null);
  const [reasonModal, setReasonModal] = useState<{
    worker: UserProfile;
    targetStatus: 'REJECTED' | 'SUSPENDED';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');

  const loadTeam = () => {
    if (connectivity !== 'online') return;
    usersApi
      .list({
        accountStatus: statusFilter === 'ALL' ? undefined : statusFilter,
        search: debouncedSearch.trim() || undefined,
        limit: 50,
      })
      .then((res) => setWorkers(res.items))
      .catch((err) => setError(getApiErrorMessage(err, 'Failed to load team workers')));
  };

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  useEffect(() => {
    loadTeam();
  }, [connectivity, statusFilter, debouncedSearch]);

  const handleStatusUpdate = async (
    worker: UserProfile,
    nextStatus: AccountStatus,
    reason?: string
  ) => {
    setError(null);
    try {
      await usersApi.updateStatus(worker._id, nextStatus, reason);
      loadTeam();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update worker status'));
    }
  };

  return (
    <DashboardLayout title={title}>
      <div className="space-y-4">
        {connectivity !== 'online' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
            Team approval and worker management require a live server-verified connection.
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search team workers..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as AccountStatus | 'ALL')}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="ALL">All Statuses</option>
            {ACCOUNT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>

        {reasonModal && (
          <div className="rounded-xl border border-rose-200 bg-white p-4 shadow-sm dark:border-rose-900 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-300">
              {reasonModal.targetStatus === 'REJECTED' ? 'Reject Worker' : 'Suspend Worker'}:{' '}
              {reasonModal.worker.fullName}
            </h3>
            <div className="mt-3 flex flex-wrap gap-3">
              <input
                type="text"
                value={reasonText}
                onChange={(e) => setReasonText(e.target.value)}
                placeholder="Enter mandatory reason..."
                className="min-w-[240px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={reasonText.trim().length < 3}
                onClick={async () => {
                  await handleStatusUpdate(
                    reasonModal.worker,
                    reasonModal.targetStatus,
                    reasonText.trim()
                  );
                  setReasonModal(null);
                  setReasonText('');
                }}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Confirm {reasonModal.targetStatus}
              </button>
              <button
                type="button"
                onClick={() => {
                  setReasonModal(null);
                  setReasonText('');
                }}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {workers.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No team workers found"
            description="Workers who select you during registration or are assigned to you by an Administrator appear here."
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Worker</th>
                    <th className="px-4 py-3">Account Status</th>
                    <th className="px-4 py-3">Last Login</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {workers.map((w) => (
                    <tr key={w._id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">{w.fullName}</p>
                        <p className="text-xs text-slate-500">{w.email}</p>
                        {w.rejectionReason && (
                          <p className="mt-0.5 text-[11px] text-rose-600">{w.rejectionReason}</p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <AccountStatusBadge status={w.accountStatus} />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(w.lastLoginAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          {w.accountStatus === 'PENDING_APPROVAL' && (
                            <>
                              <button
                                type="button"
                                disabled={connectivity !== 'online'}
                                onClick={() =>
                                  handleStatusUpdate(w, 'APPROVED', 'Approved by team Coordinator')
                                }
                                className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                disabled={connectivity !== 'online'}
                                onClick={() =>
                                  setReasonModal({ worker: w, targetStatus: 'REJECTED' })
                                }
                                className="inline-flex items-center gap-1 rounded border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Reject
                              </button>
                            </>
                          )}
                          {w.accountStatus === 'APPROVED' && (
                            <button
                              type="button"
                              disabled={connectivity !== 'online'}
                              onClick={() =>
                                setReasonModal({ worker: w, targetStatus: 'SUSPENDED' })
                              }
                              className="inline-flex items-center gap-1 rounded border border-amber-300 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-40"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Suspend
                            </button>
                          )}
                          {(w.accountStatus === 'SUSPENDED' || w.accountStatus === 'INACTIVE') && (
                            <button
                              type="button"
                              disabled={connectivity !== 'online'}
                              onClick={() =>
                                handleStatusUpdate(w, 'APPROVED', 'Reactivated by Coordinator')
                              }
                              className="inline-flex items-center gap-1 rounded border border-emerald-300 px-2.5 py-1 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-40"
                            >
                              <UserCheck className="h-3.5 w-3.5" />
                              Reactivate
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
