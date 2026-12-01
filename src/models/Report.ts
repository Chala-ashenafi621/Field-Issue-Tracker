import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  REPORT_CATEGORIES,
  REPORT_PRIORITIES,
  REPORT_STATUSES,
  type ReportCategory,
  type ReportPriority,
  type ReportStatus,
} from '../constants/domain.js';

export interface IStatusHistoryEntry {
  previousStatus: ReportStatus | null;
  newStatus: ReportStatus;
  changedBy: mongoose.Types.ObjectId;
  reason?: string;
  changedAt: Date;
}

export interface IReport {
  localId: string;
  title: string;
  category: ReportCategory;
  description: string;
  location: string;
  priority: ReportPriority;
  status: ReportStatus;
  photoDataUrl?: string;
  photoName?: string;
  reportedAt: Date;
  createdBy: mongoose.Types.ObjectId;
  assignedTo?: mongoose.Types.ObjectId | null;
  version: number;
  rejectionReason?: string;
  reopenReason?: string;
  correctionNote?: string;
  lastSyncedAt?: Date;
  statusHistory: IStatusHistoryEntry[];
  createdAt: Date;
  updatedAt: Date;
}

export interface ReportDocument extends IReport, Document {
  _id: mongoose.Types.ObjectId;
}

const statusHistorySchema = new Schema<IStatusHistoryEntry>(
  {
    previousStatus: {
      type: String,
      enum: [...REPORT_STATUSES, null],
      default: null,
    },
    newStatus: {
      type: String,
      enum: REPORT_STATUSES,
      required: true,
    },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    changedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const reportSchema = new Schema<ReportDocument>(
  {
    localId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 160,
    },
    category: {
      type: String,
      enum: REPORT_CATEGORIES,
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 5,
      maxlength: 3000,
    },
    location: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 300,
    },
    priority: {
      type: String,
      enum: REPORT_PRIORITIES,
      required: true,
      default: 'Medium',
      index: true,
    },
    status: {
      type: String,
      enum: REPORT_STATUSES,
      required: true,
      default: 'Draft',
      index: true,
    },
    photoDataUrl: {
      type: String,
      maxlength: 450000,
    },
    photoName: {
      type: String,
      trim: true,
      maxlength: 180,
    },
    reportedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    version: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    reopenReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    correctionNote: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    lastSyncedAt: {
      type: Date,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.__v;
        return ret;
      },
    },
  }
);

reportSchema.index({ createdBy: 1, status: 1, createdAt: -1 });
reportSchema.index({ status: 1, priority: 1, createdAt: -1 });

export const Report: Model<ReportDocument> =
  mongoose.models.Report || mongoose.model<ReportDocument>('Report', reportSchema);
