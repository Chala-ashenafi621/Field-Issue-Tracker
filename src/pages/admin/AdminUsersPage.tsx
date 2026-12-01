import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Edit2,
  Plus,
  Search,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { AccountStatusBadge, RoleBadge } from '../../components/ui/Badge';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { useDebounce } from '../../hooks/useDebounce';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { authApi, getApiErrorMessage, usersApi } from '../../services/api';
import {
  ACCOUNT_STATUSES,
  ROLES,
  type AccountStatus,
  type ApprovedCoordinatorOption,
  type UserProfile,
  type UserRole,
} from '../../types';
import { formatDateTime } from '../../utils/format';
import { createUserFormSchema, type CreateUserFormValues } from '../../validation/schemas';

export function AdminUsersPage({
  roleFilter,
  initialStatusFilter = 'ALL',
  title,
}: {
  roleFilter?: UserRole;
  initialStatusFilter?: AccountStatus | 'ALL';
  title: string;
}) {
  const { user: currentUser } = useAuth();
  const { connectivity } = useSync();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [coordinators, setCoordinators] = useState<ApprovedCoordinatorOption[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<AccountStatus | 'ALL'>(initialStatusFilter);
  const [coordFilter, setCoordFilter] = useState<string>('ALL');
  const debouncedSearch = useDebounce(search, 250);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [reasonModal, setReasonModal] = useState<{
    user: UserProfile;
    targetStatus: 'REJECTED' | 'SUSPENDED';
  } | null>(null);
  const [reasonText, setReasonText] = useState('');

  const {
    register,
    watch,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserFormSchema),
    defaultValues: {
      role: roleFilter || 'FIELD_WORKER',
    },
  });

  const createRole = watch('role');

  const loadCoordinators = () => {
    if (connectivity !== 'online') return;
    authApi
      .listApprovedCoordinators()
      .then(setCoordinators)
      .catch(() => {});
  };

  const loadUsers = () => {
    if (connectivity !== 'online') return;
    usersApi
      .list({
        role: roleFilter,
        accountStatus: statusFilter === 'ALL' ? undefined : statusFilter,
        assignedCoordinator: coordFilter === 'ALL' ? undefined : coordFilter,
        search: debouncedSearch.trim() || undefined,
        limit: 50,
      })
      .then((res) => setUsers(res.items))
      .catch((err) => setError(getApiErrorMessage(err, 'Failed to load users')));
  };

  useEffect(() => {
    setStatusFilter(initialStatusFilter);
  }, [initialStatusFilter]);

  useEffect(() => {
    loadCoordinators();
  }, [connectivity]);

  useEffect(() => {
    loadUsers();
  }, [connectivity, roleFilter, statusFilter, coordFilter, debouncedSearch]);

  const onCreateUser = async (values: CreateUserFormValues) => {
    setError(null);
    try {
      await usersApi.create({
        ...values,
        accountStatus: 'APPROVED',
        assignedCoordinatorId:
          values.role === 'FIELD_WORKER' && values.assignedCoordinatorId
            ? values.assignedCoordinatorId
            : undefined,
      });
      reset({ fullName: '', email: '', password: '', role: roleFilter || 'FIELD_WORKER' });
      setShowCreate(false);
      loadUsers();
      loadCoordinators();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create user'));
    }
  };

  const handleStatusChange = async (
    target: UserProfile,
    nextStatus: AccountStatus,
    reason?: string
  ) => {
    setError(null);
    try {
      await usersApi.updateStatus(target._id, nextStatus, reason);
      loadUsers();
      loadCoordinators();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update account status'));
    }
  };

  const handleConfirmReasonStatus = async () => {
    if (!reasonModal) return;
    await handleStatusChange(reasonModal.user, reasonModal.targetStatus, reasonText.trim());
    setReasonModal(null);
    setReasonText('');
  };

  const handleAssignCoordinator = async (worker: UserProfile, coordinatorId: string) => {
    if (!coordinatorId) return;
    setError(null);
    try {
      await usersApi.assignCoordinator(worker._id, coordinatorId);
      loadUsers();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to assign or transfer worker'));
    }
  };

  const handleRoleChange = async (target: UserProfile, role: UserRole) => {
    setError(null);
    try {
      await usersApi.updateRole(target._id, role);
      loadUsers();
      loadCoordinators();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to change user role'));
    }
  };

  const handleSaveEdit = async () => {
    if (!editingUser) return;
    setError(null);
    try {
      await usersApi.update(editingUser._id, { fullName: editName, email: editEmail });
      setEditingUser(null);
      loadUsers();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update user'));
    }
  };

  return (
    <DashboardLayout title={title}>
      <div className="space-y-4">
        {connectivity !== 'online' && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
            Administrative user management requires a live server-verified connection.
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 flex-1">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name or email..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as AccountStatus | 'ALL')}
              aria-label="Filter by account status"
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="ALL">All Statuses</option>
              {ACCOUNT_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            {(!roleFilter || roleFilter === 'FIELD_WORKER') && (
              <select
                value={coordFilter}
                onChange={(e) => setCoordFilter(e.target.value)}
                aria-label="Filter by Coordinator"
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="ALL">All Coordinators</option>
                {coordinators.map((c) => (
                  <option key={c._id} value={c._id}>
                    Coordinator: {c.fullName}
                  </option>
                ))}
              </select>
            )}
          </div>

          <button
            type="button"
            disabled={connectivity !== 'online'}
            onClick={() => setShowCreate((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Create User Account
          </button>
        </div>

        {showCreate && (
          <form
            onSubmit={handleSubmit(onCreateUser)}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Provision New Approved Account</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <input
                  type="text"
                  placeholder="Full name"
                  {...register('fullName')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                {errors.fullName && (
                  <p className="mt-1 text-xs text-rose-600">{errors.fullName.message}</p>
                )}
              </div>
              <div>
                <input
                  type="email"
                  placeholder="Email address"
                  {...register('email')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                {errors.email && (
                  <p className="mt-1 text-xs text-rose-600">{errors.email.message}</p>
                )}
              </div>
              <div>
                <input
                  type="password"
                  placeholder="Strong password"
                  {...register('password')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                />
                {errors.password && (
                  <p className="mt-1 text-xs text-rose-600">{errors.password.message}</p>
                )}
              </div>
              <div>
                <select
                  {...register('role')}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              {createRole === 'FIELD_WORKER' && (
                <div>
                  <select
                    {...register('assignedCoordinatorId')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  >
                    <option value="">Assign Coordinator (optional)</option>
                    {coordinators.map((c) => (
                      <option key={c._id} value={c._id}>
                        {c.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-lg bg-brand-600 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                {isSubmitting ? 'Creating...' : 'Create Account'}
              </button>
            </div>
          </form>
        )}

        {editingUser && (
          <div className="rounded-xl border border-blue-200 bg-white p-4 shadow-sm dark:border-blue-900 dark:bg-slate-900">
            <h3 className="text-sm font-semibold">Edit User: {editingUser.fullName}</h3>
            <div className="mt-3 flex flex-wrap gap-3">
              <input
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                onClick={handleSaveEdit}
                className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white"
              >
                Save Changes
              </button>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {reasonModal && (
          <div className="rounded-xl border border-rose-200 bg-white p-4 shadow-sm dark:border-rose-900 dark:bg-slate-900">
            <h3 className="text-sm font-semibold text-rose-700 dark:text-rose-300">
              {reasonModal.targetStatus === 'REJECTED' ? 'Reject Account' : 'Suspend Account'}:{' '}
              {reasonModal.user.fullName}
            </h3>
            <div className="mt-3 flex flex-wrap gap-3">
              <input
                type="text"
                value={reasonText}
                onChange={(e) => setReasonText(e.target.value)}
                placeholder="Enter mandatory reason (min 3 characters)..."
                className="min-w-[260px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={reasonText.trim().length < 3}
                onClick={handleConfirmReasonStatus}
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

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Assigned Coordinator</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {users.map((u) => {
                  const isSelf = u._id === currentUser?._id;
                  const coordObj =
                    u.assignedCoordinator && typeof u.assignedCoordinator === 'object'
                      ? u.assignedCoordinator
                      : null;
                  const coordId = coordObj
                    ? coordObj._id
                    : typeof u.assignedCoordinator === 'string'
                      ? u.assignedCoordinator
                      : '';
                  return (
                    <tr key={u._id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">{u.fullName}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                        {u.rejectionReason && (
                          <p className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-400">
                            Reason: {u.rejectionReason}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {isSelf ? (
                          <RoleBadge role={u.role} />
                        ) : (
                          <select
                            value={u.role}
                            disabled={connectivity !== 'online'}
                            onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                            aria-label={`Change role for ${u.fullName}`}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                          >
                            {ROLES.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <AccountStatusBadge status={u.accountStatus} />
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {u.role === 'FIELD_WORKER' ? (
                          <select
                            value={coordId}
                            disabled={connectivity !== 'online'}
                            onChange={(e) => handleAssignCoordinator(u, e.target.value)}
                            aria-label={`Assign coordinator for ${u.fullName}`}
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-950"
                          >
                            <option value="">Unassigned</option>
                            {coordinators.map((c) => (
                              <option key={c._id} value={c._id}>
                                {c.fullName}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(u.lastLoginAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingUser(u);
                              setEditName(u.fullName);
                              setEditEmail(u.email);
                            }}
                            className="rounded border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                            title="Edit user"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          {!isSelf && u.accountStatus !== 'APPROVED' && (
                            <button
                              type="button"
                              disabled={connectivity !== 'online'}
                              onClick={() =>
                                handleStatusChange(u, 'APPROVED', 'Approved by Administrator')
                              }
                              className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-40"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {u.accountStatus === 'PENDING_APPROVAL' ? 'Approve' : 'Reactivate'}
                            </button>
                          )}
                          {!isSelf && u.accountStatus === 'PENDING_APPROVAL' && (
                            <button
                              type="button"
                              disabled={connectivity !== 'online'}
                              onClick={() => setReasonModal({ user: u, targetStatus: 'REJECTED' })}
                              className="inline-flex items-center gap-1 rounded border border-rose-300 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-800 dark:text-rose-400"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                              Reject
                            </button>
                          )}
                          {!isSelf && u.accountStatus === 'APPROVED' && (
                            <button
                              type="button"
                              disabled={connectivity !== 'online'}
                              onClick={() =>
                                setReasonModal({ user: u, targetStatus: 'SUSPENDED' })
                              }
                              className="inline-flex items-center gap-1 rounded border border-amber-300 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-40 dark:border-amber-800 dark:text-amber-300"
                            >
                              <Ban className="h-3.5 w-3.5" />
                              Suspend
                            </button>
                          )}
                          {!isSelf && u.accountStatus === 'SUSPENDED' && (
                            <button
                              type="button"
                              disabled={connectivity !== 'online'}
                              onClick={() =>
                                handleStatusChange(u, 'APPROVED', 'Reactivated by Administrator')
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
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
}
