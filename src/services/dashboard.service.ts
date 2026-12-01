import { getDatabaseStatus } from '../config/db.js';
import { REPORT_CATEGORIES, REPORT_PRIORITIES } from '../constants/domain.js';
import { Activity } from '../models/Activity.js';
import { Report } from '../models/Report.js';
import { SyncLog } from '../models/SyncLog.js';
import { userRepository } from '../repositories/user.repository.js';

export const dashboardService = {
  async getWorkerDashboard(userId: string) {
    const [
      totalReports,
      draftReports,
      submittedReports,
      assignedReports,
      inProgressReports,
      resolvedReports,
      rejectedReports,
      reopenedReports,
      recentReports,
      recentActivities,
      priorityCounts,
    ] = await Promise.all([
      Report.countDocuments({ createdBy: userId }).exec(),
      Report.countDocuments({ createdBy: userId, status: 'Draft' }).exec(),
      Report.countDocuments({ createdBy: userId, status: 'Submitted' }).exec(),
      Report.countDocuments({ createdBy: userId, status: 'Assigned' }).exec(),
      Report.countDocuments({ createdBy: userId, status: 'In Progress' }).exec(),
      Report.countDocuments({ createdBy: userId, status: 'Resolved' }).exec(),
      Report.countDocuments({ createdBy: userId, status: 'Rejected' }).exec(),
      Report.countDocuments({ createdBy: userId, status: 'Reopened' }).exec(),
      Report.find({ createdBy: userId })
        .populate('assignedTo', 'fullName email')
        .sort({ updatedAt: -1 })
        .limit(6)
        .exec(),
      Activity.find({ actorId: userId }).sort({ timestamp: -1 }).limit(8).exec(),
      Promise.all(
        REPORT_PRIORITIES.map(async (priority) => ({
          priority,
          count: await Report.countDocuments({ createdBy: userId, priority }).exec(),
        }))
      ),
    ]);

    return {
      stats: {
        totalReports,
        draftReports,
        submittedReports,
        assignedReports,
        inProgressReports,
        resolvedReports,
        rejectedReports,
        reopenedReports,
      },
      priorityDistribution: priorityCounts,
      recentReports,
      recentActivities,
    };
  },

  async getCoordinatorDashboard() {
    const nonDraft = { status: { $ne: 'Draft' } };

    const [
      totalReports,
      awaitingReview,
      assigned,
      inProgress,
      resolved,
      rejected,
      reopened,
      criticalPriority,
      latestSubmissions,
      attentionReports,
      categoryBreakdown,
      priorityBreakdown,
      recentActivities,
    ] = await Promise.all([
      Report.countDocuments(nonDraft).exec(),
      Report.countDocuments({ status: 'Submitted' }).exec(),
      Report.countDocuments({ status: 'Assigned' }).exec(),
      Report.countDocuments({ status: 'In Progress' }).exec(),
      Report.countDocuments({ status: 'Resolved' }).exec(),
      Report.countDocuments({ status: 'Rejected' }).exec(),
      Report.countDocuments({ status: 'Reopened' }).exec(),
      Report.countDocuments({
        status: { $nin: ['Draft', 'Resolved', 'Rejected'] },
        priority: 'Critical',
      }).exec(),
      Report.find({ status: 'Submitted' })
        .populate('createdBy', 'fullName email')
        .sort({ createdAt: -1 })
        .limit(6)
        .exec(),
      Report.find({
        status: { $in: ['Submitted', 'Reopened', 'Assigned'] },
        priority: { $in: ['Critical', 'High'] },
      })
        .populate('createdBy', 'fullName email')
        .populate('assignedTo', 'fullName email')
        .sort({ createdAt: -1 })
        .limit(6)
        .exec(),
      Promise.all(
        REPORT_CATEGORIES.map(async (category) => ({
          category,
          count: await Report.countDocuments({ ...nonDraft, category }).exec(),
        }))
      ),
      Promise.all(
        REPORT_PRIORITIES.map(async (priority) => ({
          priority,
          count: await Report.countDocuments({ ...nonDraft, priority }).exec(),
        }))
      ),
      Activity.find().populate('actorId', 'fullName role').sort({ timestamp: -1 }).limit(10).exec(),
    ]);

    return {
      stats: {
        totalReports,
        awaitingReview,
        assigned,
        inProgress,
        resolved,
        rejected,
        reopened,
        criticalPriority,
      },
      latestSubmissions,
      attentionReports,
      categoryBreakdown,
      priorityBreakdown,
      recentActivities,
    };
  },

  async getAdminDashboard() {
    const [
      userStats,
      totalReports,
      synchronizedReports,
      failedSyncCount,
      conflictSyncCount,
      totalSyncLogs,
      recentActivities,
      recentSyncLogs,
      statusBreakdown,
    ] = await Promise.all([
      userRepository.getStats(),
      Report.countDocuments().exec(),
      Report.countDocuments({ lastSyncedAt: { $ne: null } }).exec(),
      SyncLog.countDocuments({ result: 'FAILED' }).exec(),
      SyncLog.countDocuments({ result: 'CONFLICT' }).exec(),
      SyncLog.countDocuments().exec(),
      Activity.find().populate('actorId', 'fullName email role').sort({ timestamp: -1 }).limit(10).exec(),
      SyncLog.find()
        .populate('userId', 'fullName email')
        .sort({ timestamp: -1 })
        .limit(10)
        .exec(),
      Promise.all(
        ['Draft', 'Submitted', 'Assigned', 'In Progress', 'Resolved', 'Rejected', 'Reopened'].map(
          async (status) => ({
            status,
            count: await Report.countDocuments({ status }).exec(),
          })
        )
      ),
    ]);

    return {
      stats: {
        ...userStats,
        totalReports,
        synchronizedReports,
        failedSyncCount,
        conflictSyncCount,
        totalSyncLogs,
        databaseStatus: getDatabaseStatus(),
      },
      statusBreakdown,
      recentActivities,
      recentSyncLogs,
    };
  },
};
