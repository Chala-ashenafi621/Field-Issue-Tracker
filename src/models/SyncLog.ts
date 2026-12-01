import mongoose, { Schema, type Document, type Model } from 'mongoose';

export const SYNC_OPERATIONS = [
  'CREATE',
  'UPDATE',
  'SUBMIT',
  'RESUBMIT',
  'CONFLICT_CHECK',
] as const;
export type SyncOperation = (typeof SYNC_OPERATIONS)[number];

export const SYNC_RESULTS = [
  'SUCCESS',
  'FAILED',
  'CONFLICT',
  'DUPLICATE_IDEMPOTENT',
] as const;
export type SyncResult = (typeof SYNC_RESULTS)[number];

export interface ISyncLog {
  reportLocalId: string;
  reportId?: mongoose.Types.ObjectId | null;
  userId: mongoose.Types.ObjectId;
  operation: SyncOperation;
  result: SyncResult;
  errorMessage?: string;
  attemptCount: number;
  timestamp: Date;
}

export interface SyncLogDocument extends ISyncLog, Document {
  _id: mongoose.Types.ObjectId;
}

const syncLogSchema = new Schema<SyncLogDocument>(
  {
    reportLocalId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    reportId: {
      type: Schema.Types.ObjectId,
      ref: 'Report',
      default: null,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    operation: {
      type: String,
      enum: SYNC_OPERATIONS,
      required: true,
    },
    result: {
      type: String,
      enum: SYNC_RESULTS,
      required: true,
      index: true,
    },
    errorMessage: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    attemptCount: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    timestamp: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: false,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

syncLogSchema.index({ userId: 1, timestamp: -1 });
syncLogSchema.index({ result: 1, timestamp: -1 });

export const SyncLog: Model<SyncLogDocument> =
  mongoose.models.SyncLog || mongoose.model<SyncLogDocument>('SyncLog', syncLogSchema);
