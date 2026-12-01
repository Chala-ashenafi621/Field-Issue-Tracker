import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  ACTIVITY_ACTIONS,
  ROLES,
  type ActivityAction,
  type UserRole,
} from '../constants/domain.js';

export interface IActivity {
  reportId?: mongoose.Types.ObjectId | null;
  actorId: mongoose.Types.ObjectId;
  actorRole: UserRole;
  action: ActivityAction;
  description: string;
  metadata: Record<string, unknown>;
  timestamp: Date;
}

export interface ActivityDocument extends IActivity, Document {
  _id: mongoose.Types.ObjectId;
}

const activitySchema = new Schema<ActivityDocument>(
  {
    reportId: {
      type: Schema.Types.ObjectId,
      ref: 'Report',
      default: null,
      index: true,
    },
    actorId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actorRole: {
      type: String,
      enum: ROLES,
      required: true,
    },
    action: {
      type: String,
      enum: ACTIVITY_ACTIONS,
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    metadata: {
      type: Schema.Types.Mixed,
      default: {},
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

activitySchema.index({ reportId: 1, timestamp: -1 });
activitySchema.index({ timestamp: -1 });

export const Activity: Model<ActivityDocument> =
  mongoose.models.Activity || mongoose.model<ActivityDocument>('Activity', activitySchema);
