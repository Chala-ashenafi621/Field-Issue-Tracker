import { AlertTriangle, CheckCircle2, Clock, Edit3, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { db } from '../../database/db';
import { deleteLocalDraft } from '../../database/reportStore';
import {
  activitiesApi,
  getApiErrorMessage,
  reportsApi,
  usersApi,
} from '../../services/api';
import type { ActivityRecord, ReportRecord, ReportStatus, UserRole } from '../../types';
import { formatDateTime } from '../../utils/format';
import { PriorityBadge, StatusBadge, SyncBadge } from '../ui/Badge';
import { ReportForm } from './ReportForm';

interface ReportDetailModalProps {
  report: ReportRecord | null;
  onClose: () => void;
  onUpdated: () => void;
}

export function ReportDetailModal({ report, onClose, onUpdated }: ReportDetailModalProps) {
  const { user } = useAuth();
  const { connectivity } = useSync();
  const [editing, setEditing] = useState(false);
  const [resubmitting, setResubmitting] = useState(false);
  const [assignees, setAssignees] = useState<Array<{ _id: string; fullName: string; role: UserRole }>>(
    []
  );
  const [selectedAssignee, setSelectedAssignee] = useState('');
  const [reason, setReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [activities, setActivities] = useState<ActivityRecord[]>([]);

  useEffect(() => {
    if (!report) return;
    setEditing(false);
    setResubmitting(false);
    setActionError(null);
    setReason('');

    if (
      connectivity === 'online' &&
      (user?.role === 'COORDINATOR' || user?.role === 'ADMIN')
    ) {
      usersApi
        .listAssignees()
        .then((list) => {
          setAssignees(list);
          if (list.length > 0 && !selectedAssignee) {
            setSelectedAssignee(list[0]._id);
          }
        })
        .catch(() => {});
    }

    if (connectivity === 'online' && report.serverId) {
      activitiesApi
        .listForReport(report.serverId)
        .then((items) => setActivities(items))
        .catch(() => {});
    } else {
      db.activities
        .where('reportLocalId')
        .equals(report.localId)
        .toArray()
        .then(setActivities)
        .catch(() => {});
    }
  }, [report?.localId, report?.serverId, connectivity, user?.role]);

  if (!report || !user) return null;

  const isOwner = report.createdById === user._id;
  const isCoordinatorOrAdmin = user.role === 'COORDINATOR' || user.role === 'ADMIN';

  const handleStatusChange = async (nextStatus: ReportStatus) => {
    if (!report.serverId) {
      setActionError('Report must be synchronized with the backend before coordinator status changes.');
      return;
    }
    setBusy(true);
    setActionError(null);
    try {
      const updated = await reportsApi.updateStatus(report.serverId, {
        status: nextStatus,
        assignedTo: nextStatus === 'Assigned' ? selectedAssignee : undefined,
        reason: reason.trim() || undefined,
        version: report.version,
      });
      await db.reports.put(updated);
      onUpdated();
      onClose();
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Failed to update report status'));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDraft = async () => {
    setBusy(true);
    setActionError(null);
    try {
      if (report.serverId && connectivity === 'online') {
        await reportsApi.remove(report.serverId);
      }
      await deleteLocalDraft(report.localId);
      onUpdated();
      onClose();
    } catch (err) {
      setActionError(getApiErrorMessage(err, 'Failed to delete draft'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4 dark:border-slate-800">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                {report.title || report.category}
              </h2>
              <StatusBadge status={report.status} />
              <PriorityBadge priority={report.priority} />
              <SyncBadge syncStatus={report.syncStatus} />
            </div>
            <p className="mt-1 text-xs font-medium text-brand-600 dark:text-blue-400">
              {report.category}
            </p>
            <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
              Local UUID: {report.localId} {report.serverId ? `• Server ID: ${report.serverId}` : ''} • v
              {report.version}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {report.conflictMessage && (
          <div className="mt-4 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              <p className="font-semibold">Synchronization Conflict Resolved by Server</p>
              <p>{report.conflictMessage}</p>
            </div>
          </div>
        )}

        {report.syncError && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
            <strong>Last Sync Error:</strong> {report.syncError}
          </div>
        )}

        {actionError && (
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
            {actionError}
          </div>
        )}

        {editing || resubmitting ? (
          <div className="mt-4">
            <ReportForm
              existingReport={report}
              resubmitRejected={resubmitting}
              onSaved={() => {
                onUpdated();
                onClose();
              }}
              onCancel={() => {
                setEditing(false);
                setResubmitting(false);
              }}
            />
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            <div className="grid gap-4 rounded-xl bg-slate-50 p-4 text-sm dark:bg-slate-800/50 sm:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-slate-500">Location</p>
                <p className="font-medium text-slate-900 dark:text-white">{report.location}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Reported At</p>
                <p className="font-medium text-slate-900 dark:text-white">
                  {formatDateTime(report.reportedAt)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Created By</p>
                <p className="font-medium text-slate-900 dark:text-white">{report.createdByName}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Assigned Coordinator</p>
                <p className="font-medium text-slate-900 dark:text-white">
                  {report.assignedToName || 'Unassigned'}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Last Synchronized</p>
                <p className="font-medium text-slate-900 dark:text-white">
                  {formatDateTime(report.lastSyncedAt)}
                </p>
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Description
              </p>
              <p className="mt-1.5 whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                {report.description}
              </p>
            </div>

            {report.photoDataUrl && (
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Attached Field Photo {report.photoName ? `(${report.photoName})` : ''}
                </p>
                <img
                  src={report.photoDataUrl}
                  alt={report.photoName || 'Attached issue evidence'}
                  className="mt-2 max-h-72 w-auto rounded-xl border border-slate-200 object-contain dark:border-slate-700"
                />
              </div>
            )}

            {report.rejectionReason && (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300">
                <p className="font-semibold">Rejection Reason</p>
                <p>{report.rejectionReason}</p>
              </div>
            )}

            {report.reopenReason && (
              <div className="rounded-lg border border-orange-200 bg-orange-50 p-3 text-sm text-orange-800 dark:border-orange-900/50 dark:bg-orange-950/40 dark:text-orange-300">
                <p className="font-semibold">Reopen Reason</p>
                <p>{report.reopenReason}</p>
              </div>
            )}

            {/* Field Worker Draft & Rejected Correction Actions */}
            {isOwner && (report.status === 'Draft' || report.status === 'Rejected') && (
              <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                {report.status === 'Draft' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditing(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit / Submit Draft
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDeleteDraft}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete Draft
                    </button>
                  </>
                )}
                {report.status === 'Rejected' && (
                  <button
                    type="button"
                    onClick={() => setResubmitting(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    Correct & Resubmit Report
                  </button>
                )}
              </div>
            )}

            {/* Coordinator / Admin Workflow Controls */}
            {isCoordinatorOrAdmin && report.status !== 'Draft' && (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  Coordinator Workflow Actions
                </p>

                {connectivity !== 'online' ? (
                  <p className="text-xs text-amber-700 dark:text-amber-400">
                    Coordinator workflow transitions require an active backend connection.
                  </p>
                ) : (
                  <>
                    {(report.status === 'Submitted' || report.status === 'Reopened') && (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={selectedAssignee}
                          onChange={(e) => setSelectedAssignee(e.target.value)}
                          aria-label="Assign coordinator"
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          {assignees.map((a) => (
                            <option key={a._id} value={a._id}>
                              {a.fullName} ({a.role})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          disabled={busy || !selectedAssignee}
                          onClick={() => handleStatusChange('Assigned')}
                          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                        >
                          Assign Report
                        </button>
                      </div>
                    )}

                    {(report.status === 'Assigned' || report.status === 'Reopened') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusChange('In Progress')}
                        className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
                      >
                        Move to In Progress
                      </button>
                    )}

                    {report.status === 'In Progress' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleStatusChange('Resolved')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Mark Resolved
                      </button>
                    )}

                    {(report.status === 'Submitted' ||
                      report.status === 'Assigned' ||
                      report.status === 'Resolved') && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="text"
                          value={reason}
                          onChange={(e) => setReason(e.target.value)}
                          placeholder={
                            report.status === 'Resolved'
                              ? 'Mandatory reopening reason...'
                              : 'Mandatory rejection reason...'
                          }
                          className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                        />
                        {report.status === 'Resolved' ? (
                          <button
                            type="button"
                            disabled={busy || reason.trim().length < 3}
                            onClick={() => handleStatusChange('Reopened')}
                            className="rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                          >
                            Reopen Report
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy || reason.trim().length < 3}
                            onClick={() => handleStatusChange('Rejected')}
                            className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50"
                          >
                            Reject Report
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* Status & Activity History */}
            <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Activity & Status History
              </h3>
              <div className="mt-3 space-y-2.5">
                {(report.statusHistory || []).map((entry, idx) => (
                  <div
                    key={idx}
                    className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300"
                  >
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <div>
                      <span className="font-medium text-slate-900 dark:text-white">
                        {entry.previousStatus ? `${entry.previousStatus} → ` : ''}
                        {entry.newStatus}
                      </span>{' '}
                      <span className="text-slate-400">• {formatDateTime(entry.changedAt)}</span>
                      {entry.reason && <p className="text-slate-500">Reason: {entry.reason}</p>}
                    </div>
                  </div>
                ))}
                {activities.map((act) => (
                  <div
                    key={act.activityId || (act as unknown as { _id: string })._id}
                    className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300"
                  >
                    <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-500" />
                    <div>
                      <span className="font-medium">{act.description}</span>{' '}
                      <span className="text-slate-400">• {formatDateTime(act.timestamp)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
