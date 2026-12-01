import { zodResolver } from '@hookform/resolvers/zod';
import { AlertCircle, Edit2, Plus, Search, UserCheck, UserX, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { RoleBadge } from '../../components/ui/Badge';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { useDebounce } from '../../hooks/useDebounce';
import { DashboardLayout } from '../../layouts/DashboardLayout';
import { getApiErrorMessage, usersApi } from '../../services/api';
import { ROLES, type UserProfile, type UserRole } from '../../types';
import { formatDateTime } from '../../utils/format';
import { createUserFormSchema, type CreateUserFormValues } from '../../validation/schemas';

export function AdminUsersPage({
  roleFilter,
  title,
}: {
  roleFilter?: UserRole;
  title: string;
}) {
  const { user: currentUser } = useAuth();
  const { connectivity } = useSync();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 250);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateUserFormValues>({
    resolver: zodResolver(createUserFormSchema),
    defaultValues: {
      role: roleFilter || 'FIELD_WORKER',
    },
  });

  const loadUsers = () => {
    if (connectivity !== 'online') return;
    usersApi
      .list({
        role: roleFilter,
        search: debouncedSearch.trim() || undefined,
        limit: 50,
      })
      .then((res) => setUsers(res.items))
      .catch((err) => setError(getApiErrorMessage(err, 'Failed to load users')));
  };

  useEffect(() => {
    loadUsers();
  }, [connectivity, roleFilter, debouncedSearch]);

  const onCreateUser = async (values: CreateUserFormValues) => {
    setError(null);
    try {
      await usersApi.create(values);
      reset({ fullName: '', email: '', password: '', role: roleFilter || 'FIELD_WORKER' });
      setShowCreate(false);
      loadUsers();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to create user'));
    }
  };

  const handleToggleStatus = async (target: UserProfile) => {
    setError(null);
    try {
      const next = target.accountStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
      await usersApi.updateStatus(target._id, next);
      loadUsers();
    } catch (err) {
      setError(getApiErrorMessage(err, 'Failed to update account status'));
    }
  };

  const handleRoleChange = async (target: UserProfile, role: UserRole) => {
    setError(null);
    try {
      await usersApi.updateRole(target._id, role);
      loadUsers();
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
          <div className="relative min-w-[240px] flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search users by name or email..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm dark:border-slate-700 dark:bg-slate-900"
            />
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
              <h3 className="text-sm font-semibold">Provision New Account</h3>
              <button type="button" onClick={() => setShowCreate(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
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

        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {users.map((u) => {
                  const isSelf = u._id === currentUser?._id;
                  return (
                    <tr key={u._id}>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">{u.fullName}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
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
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                            u.accountStatus === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          }`}
                        >
                          {u.accountStatus}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {formatDateTime(u.lastLoginAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-2">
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
                          <button
                            type="button"
                            disabled={isSelf || connectivity !== 'online'}
                            onClick={() => handleToggleStatus(u)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700"
                          >
                            {u.accountStatus === 'ACTIVE' ? (
                              <>
                                <UserX className="h-3.5 w-3.5 text-rose-600" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                                Activate
                              </>
                            )}
                          </button>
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
