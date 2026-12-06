import { zodResolver } from '@hookform/resolvers/zod';
import { Camera, CheckCircle2, CloudOff, Save, Send, Trash2 } from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth } from '../../context/AuthContext';
import { useSync } from '../../context/SyncContext';
import { createLocalReport, updateLocalReport } from '../../database/reportStore';
import {
  REPORT_CATEGORIES,
  REPORT_PRIORITIES,
  type ReportRecord,
} from '../../types';
import { toLocalDateTimeInput } from '../../utils/format';
import { compressImageToDataUrl } from '../../utils/image';
import { reportFormSchema, type ReportFormValues } from '../../validation/schemas';

interface ReportFormProps {
  existingReport?: ReportRecord;
  resubmitRejected?: boolean;
  onSaved?: (report: ReportRecord) => void;
  onCancel?: () => void;
}

export function ReportForm({
  existingReport,
  resubmitRejected = false,
  onSaved,
  onCancel,
}: ReportFormProps) {
  const { user } = useAuth();
  const { connectivity, triggerSync } = useSync();
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(
    existingReport?.photoDataUrl
  );
  const [photoName, setPhotoName] = useState<string | undefined>(existingReport?.photoName);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'offline' | 'error';
    text: string;
  } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ReportFormValues>({
    resolver: zodResolver(reportFormSchema),
    defaultValues: {
      title: existingReport?.title || '',
      category: existingReport?.category || 'Water Supply',
      description: existingReport?.description || '',
      location: existingReport?.location || '',
      priority: existingReport?.priority || 'Medium',
      reportedAt: toLocalDateTimeInput(existingReport?.reportedAt),
      correctionNote: existingReport?.correctionNote || '',
    },
  });

  const handlePhotoSelect = async (e: ChangeEvent<HTMLInputElement>) => {
    setPhotoError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoDataUrl(compressed.dataUrl);
      setPhotoName(compressed.fileName);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Unable to attach photo');
    }
  };

  const handleSave = async (values: ReportFormValues, targetStatus: 'Draft' | 'Submitted') => {
    if (!user) return;
    setFeedback(null);

    try {
      const isoDate = new Date(values.reportedAt).toISOString();
      let saved: ReportRecord;

      if (existingReport) {
        saved = await updateLocalReport(user, existingReport.localId, {
          title: values.title,
          category: values.category,
          description: values.description,
          location: values.location,
          priority: values.priority,
          status: resubmitRejected ? 'Submitted' : targetStatus,
          photoDataUrl,
          photoName,
          reportedAt: isoDate,
          resubmit: resubmitRejected,
          correctionNote: values.correctionNote,
        });
      } else {
        saved = await createLocalReport(user, {
          title: values.title,
          category: values.category,
          description: values.description,
          location: values.location,
          priority: values.priority,
          status: targetStatus,
          photoDataUrl,
          photoName,
          reportedAt: isoDate,
        });
      }

      if (connectivity === 'online') {
        const summary = await triggerSync();
        if (summary && summary.failed === 0 && summary.conflicts === 0 && !summary.skippedReason) {
          setFeedback({
            type: 'success',
            text:
              targetStatus === 'Submitted' || resubmitRejected
                ? 'Report submitted and synchronized to PostgreSQL.'
                : 'Draft saved locally and synchronized.',
          });
        } else {
          setFeedback({
            type: 'offline',
            text: 'Report saved locally in IndexedDB. Synchronization queued or needs retry.',
          });
        }
      } else {
        setFeedback({
          type: 'offline',
          text: 'Saved locally in IndexedDB (offline). It will synchronize automatically when connectivity returns.',
        });
      }

      if (!existingReport) {
        reset({
          title: '',
          category: 'Water Supply',
          description: '',
          location: '',
          priority: 'Medium',
          reportedAt: toLocalDateTimeInput(),
          correctionNote: '',
        });
        setPhotoDataUrl(undefined);
        setPhotoName(undefined);
      }

      onSaved?.(saved);
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not save report',
      });
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {resubmitRejected
              ? 'Correct & Resubmit Rejected Report'
              : existingReport
                ? 'Edit Draft Report'
                : 'New Infrastructure Issue Report'}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Reports and photo attachments are saved immediately to IndexedDB and synchronized
            automatically when online.
          </p>
        </div>
        {connectivity !== 'online' && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            <CloudOff className="h-3.5 w-3.5" />
            Offline capture ready
          </span>
        )}
      </div>

      {feedback && (
        <div
          role="status"
          className={`mb-5 flex items-start gap-2 rounded-lg border p-3 text-sm ${
            feedback.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300'
              : feedback.type === 'offline'
                ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300'
                : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300'
          }`}
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      <form className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="title"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Report Title
          </label>
          <input
            id="title"
            type="text"
            placeholder="e.g. Ruptured Borehole #4 Hand-Pump Seal"
            {...register('title')}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="category"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Issue Category
            </label>
            <select
              id="category"
              {...register('category')}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {REPORT_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            {errors.category && (
              <p className="mt-1 text-xs text-rose-600">{errors.category.message}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="priority"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Priority Level
            </label>
            <select
              id="priority"
              {...register('priority')}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              {REPORT_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            {errors.priority && (
              <p className="mt-1 text-xs text-rose-600">{errors.priority.message}</p>
            )}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="location"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Location / Site Identifier
            </label>
            <input
              id="location"
              type="text"
              placeholder="e.g. Sector North - Borehole #4"
              {...register('location')}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            {errors.location && (
              <p className="mt-1 text-xs text-rose-600">{errors.location.message}</p>
            )}
          </div>

          <div>
            <label
              htmlFor="reportedAt"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Date & Time Observed
            </label>
            <input
              id="reportedAt"
              type="datetime-local"
              {...register('reportedAt')}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
            {errors.reportedAt && (
              <p className="mt-1 text-xs text-rose-600">{errors.reportedAt.message}</p>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="description"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Issue Description
          </label>
          <textarea
            id="description"
            rows={4}
            placeholder="Describe the infrastructure damage, safety hazard, or service interruption..."
            {...register('description')}
            className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
          />
          {errors.description && (
            <p className="mt-1 text-xs text-rose-600">{errors.description.message}</p>
          )}
        </div>

        {/* Photo Attachment (Offline-ready compressed Data URL) */}
        <div>
          <label
            htmlFor="photoAttachment"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Photo Attachment (optional)
          </label>
          <div className="mt-1.5 flex flex-wrap items-center gap-3">
            <label
              htmlFor="photoAttachment"
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Camera className="h-4 w-4 text-brand-600" />
              <span>{photoDataUrl ? 'Replace Photo' : 'Attach Field Photo'}</span>
            </label>
            <input
              id="photoAttachment"
              type="file"
              accept="image/*"
              onChange={handlePhotoSelect}
              className="sr-only"
            />
            {photoName && (
              <span className="text-xs text-slate-500 dark:text-slate-400">{photoName}</span>
            )}
            {photoDataUrl && (
              <button
                type="button"
                onClick={() => {
                  setPhotoDataUrl(undefined);
                  setPhotoName(undefined);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            )}
          </div>
          {photoError && <p className="mt-1 text-xs text-rose-600">{photoError}</p>}
          {photoDataUrl && (
            <img
              src={photoDataUrl}
              alt={photoName || 'Attached issue preview'}
              className="mt-3 h-36 w-auto rounded-lg border border-slate-200 object-cover dark:border-slate-700"
            />
          )}
        </div>

        {resubmitRejected && (
          <div>
            <label
              htmlFor="correctionNote"
              className="block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Correction Note (addressing rejection reason)
            </label>
            <input
              id="correctionNote"
              type="text"
              placeholder="Added exact asset serial number and pole identifier"
              {...register('correctionNote')}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
          )}
          {!resubmitRejected && (
            <button
              type="button"
              disabled={isSubmitting}
              onClick={handleSubmit((vals) => handleSave(vals, 'Draft'))}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Save className="h-4 w-4" />
              Save as Draft
            </button>
          )}
          <button
            type="button"
            disabled={isSubmitting}
            onClick={handleSubmit((vals) => handleSave(vals, 'Submitted'))}
            className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            {resubmitRejected ? 'Resubmit Corrected Report' : 'Submit Report'}
          </button>
        </div>
      </form>
    </div>
  );
}
