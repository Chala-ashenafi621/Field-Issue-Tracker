import { getDatabaseStatus } from '../config/db.js';
import { REPORT_CATEGORIES, REPORT_PRIORITIES } from '../constants/domain.js';
import { Activity } from '../models/Activity.js';
import { Report } from '../models/Report.js';
import { SyncLog } from '../models/SyncLog.js';
import { User } from '../models/User.js';
import { userRepository } from '../repositories/user.repository.js';

export const dashboardService = {
  async getWorkerDashboard(userId: string) {
    const [
      workerUser,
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
      userRepository.findById(userId),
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
      assignedCoordinator: workerUser?.assignedCoordinator || null,
      priorityDistribution: priorityCounts,
      recentReports,
      recentActivities,
    };
  },

  async getCoordinatorDashboard(coordinatorId: string) {
    const teamWorkerIds = await userRepository.findTeamWorkerIds(coordinatorId);
    const teamScope = {
      status: { $ne: 'Draft' },
      $or: [{ createdBy: { $in: teamWorkerIds } }, { assignedTo: coordinatorId }],
    };

    const [
      totalTeamWorkers,
      pendingWorkerApprovals,
      approvedWorkers,
      totalReports,
      awaitingReview,
      assigned,
      inProgress,
      resolved,
      rejected,
      reopened,
      criticalPriority,
      failedSyncCount,
      latestSubmissions,
      attentionReports,
      pendingWorkersList,
      categoryBreakdown,
      priorityBreakdown,
      recentActivities,
    ] = await Promise.all([
      User.countDocuments({ role: 'FIELD_WORKER', assignedCoordinator: coordinatorId }).exec(),
      User.countDocuments({
        role: 'FIELD_WORKER',
        assignedCoordinator: coordinatorId,
        accountStatus: 'PENDING_APPROVAL',
      }).exec(),
      User.countDocuments({
        role: 'FIELD_WORKER',
        assignedCoordinator: coordinatorId,
        accountStatus: 'APPROVED',
      }).exec(),
      Report.countDocuments(teamScope).exec(),
      Report.countDocuments({ ...teamScope, status: 'Submitted' }).exec(),
      Report.countDocuments({ ...teamScope, status: 'Assigned' }).exec(),
      Report.countDocuments({ ...teamScope, status: 'In Progress' }).exec(),
      Report.countDocuments({ ...teamScope, status: 'Resolved' }).exec(),
      Report.countDocuments({ ...teamScope, status: 'Rejected' }).exec(),
      Report.countDocuments({ ...teamScope, status: 'Reopened' }).exec(),
      Report.countDocuments({
        ...teamScope,
        status: { $nin: ['Draft', 'Resolved', 'Rejected'] },
        priority: 'Critical',
      }).exec(),
      SyncLog.countDocuments({
        userId: { $in: [...teamWorkerIds, coordinatorId] },
        result: 'FAILED',
      }).exec(),
      Report.find({ ...teamScope, status: 'Submitted' })
        .populate('createdBy', 'fullName email')
        .sort({ createdAt: -1 })
        .limit(6)
        .exec(),
      Report.find({
        ...teamScope,
        status: { $in: ['Submitted', 'Reopened', 'Assigned'] },
        priority: { $in: ['Critical', 'High'] },
      })
        .populate('createdBy', 'fullName email')
        .populate('assignedTo', 'fullName email')
        .sort({ createdAt: -1 })
        .limit(6)
        .exec(),
      User.find({
        role: 'FIELD_WORKER',
        assignedCoordinator: coordinatorId,
        accountStatus: 'PENDING_APPROVAL',
      })
        .select('fullName email accountStatus createdAt')
        .sort({ createdAt: -1 })
        .limit(10)
        .exec(),
      Promise.all(
        REPORT_CATEGORIES.map(async (category) => ({
          category,
          count: await Report.countDocuments({ ...teamScope, category }).exec(),
        }))
      ),
      Promise.all(
        REPORT_PRIORITIES.map(async (priority) => ({
          priority,
          count: await Report.countDocuments({ ...teamScope, priority }).exec(),
        }))
      ),
      Activity.find({
        $or: [{ actorId: coordinatorId }, { actorId: { $in: teamWorkerIds } }],
      })
        .populate('actorId', 'fullName role')
        .sort({ timestamp: -1 })
        .limit(10)
        .exec(),
    ]);

    return {
      stats: {
        totalTeamWorkers,
        pendingWorkerApprovals,
        approvedWorkers,
        totalReports,
        awaitingReview,
        assigned,
        inProgress,
        resolved,
        rejected,
        reopened,
        criticalPriority,
        failedSyncCount,
      },
      pendingWorkersList,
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
      pendingApprovals,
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
      User.find({ accountStatus: 'PENDING_APPROVAL' })
        .populate('assignedCoordinator', 'fullName email')
        .sort({ createdAt: -1 })
        .limit(15)
        .exec(),
      Activity.find().populate('actorId', 'fullName email role').sort({ timestamp: -1 }).limit(12).exec(),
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
      pendingApprovals,
      statusBreakdown,
      recentActivities,
      recentSyncLogs,
    };
  },
};
