import mongoose, { Schema, type Document, type Model } from 'mongoose';
import {
  ACCOUNT_STATUSES,
  ROLES,
  type AccountStatus,
  type UserRole,
} from '../constants/domain.js';

export interface IAccountStatusHistoryEntry {
  previousStatus: AccountStatus | null;
  newStatus: AccountStatus;
  changedBy?: mongoose.Types.ObjectId | null;
  reason?: string;
  assignedCoordinator?: mongoose.Types.ObjectId | null;
  changedAt: Date;
}

export interface IUser {
  fullName: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  accountStatus: AccountStatus;
  assignedCoordinator?: mongoose.Types.ObjectId | null;
  approvedBy?: mongoose.Types.ObjectId | null;
  approvalDate?: Date | null;
  rejectedBy?: mongoose.Types.ObjectId | null;
  rejectionDate?: Date | null;
  rejectionReason?: string;
  mustChangePassword: boolean;
  tokenVersion: number;
  accountStatusHistory: IAccountStatusHistoryEntry[];
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserDocument extends IUser, Document {
  _id: mongoose.Types.ObjectId;
}

const accountStatusHistorySchema = new Schema<IAccountStatusHistoryEntry>(
  {
    previousStatus: {
      type: String,
      enum: [...ACCOUNT_STATUSES, null],
      default: null,
    },
    newStatus: {
      type: String,
      enum: ACCOUNT_STATUSES,
      required: true,
    },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    assignedCoordinator: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    changedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const userSchema = new Schema<UserDocument>(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ROLES,
      required: true,
      default: 'FIELD_WORKER',
      index: true,
    },
    accountStatus: {
      type: String,
      enum: ACCOUNT_STATUSES,
      required: true,
      default: 'PENDING_APPROVAL',
      index: true,
    },
    assignedCoordinator: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvalDate: {
      type: Date,
      default: null,
    },
    rejectedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    rejectionDate: {
      type: Date,
      default: null,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    mustChangePassword: {
      type: Boolean,
      required: true,
      default: false,
    },
    tokenVersion: {
      type: Number,
      required: true,
      default: 0,
    },
    accountStatusHistory: {
      type: [accountStatusHistorySchema],
      default: [],
    },
    lastLoginAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret: Record<string, unknown>) {
        delete ret.passwordHash;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.index({ role: 1, accountStatus: 1 });
userSchema.index({ assignedCoordinator: 1, accountStatus: 1 });

export const User: Model<UserDocument> =
  mongoose.models.User || mongoose.model<UserDocument>('User', userSchema);
