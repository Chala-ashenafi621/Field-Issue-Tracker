import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { SyncProvider } from './context/SyncContext';
import { ThemeProvider } from './context/ThemeContext';
import { AdminActivitiesPage } from './pages/admin/AdminActivitiesPage';
import { AdminAnalyticsPage } from './pages/admin/AdminAnalyticsPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminHealthPage } from './pages/admin/AdminHealthPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminSyncPage } from './pages/admin/AdminSyncPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { ChangeInitialPasswordPage } from './pages/auth/ChangeInitialPasswordPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { UnauthorizedPage } from './pages/auth/UnauthorizedPage';
import { ProfilePage } from './pages/common/ProfilePage';
import { SettingsPage } from './pages/common/SettingsPage';
import { CoordinatorActivitiesPage } from './pages/coordinator/CoordinatorActivitiesPage';
import { CoordinatorAnalyticsPage } from './pages/coordinator/CoordinatorAnalyticsPage';
import { CoordinatorDashboardPage } from './pages/coordinator/CoordinatorDashboardPage';
import { CoordinatorReportsPage } from './pages/coordinator/CoordinatorReportsPage';
import { CoordinatorTeamPage } from './pages/coordinator/CoordinatorTeamPage';
import { LandingPage } from './pages/public/LandingPage';
import { WorkerActivitiesPage } from './pages/worker/WorkerActivitiesPage';
import { WorkerCreateReportPage } from './pages/worker/WorkerCreateReportPage';
import { WorkerDashboardPage } from './pages/worker/WorkerDashboardPage';
import { WorkerNotificationsPage } from './pages/worker/WorkerNotificationsPage';
import { WorkerReportsPage } from './pages/worker/WorkerReportsPage';
import { WorkerSyncPage } from './pages/worker/WorkerSyncPage';
import { ProtectedRoute } from './routes/ProtectedRoute';

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/register/worker" element={<RegisterPage defaultRole="FIELD_WORKER" />} />
      <Route path="/register/coordinator" element={<RegisterPage defaultRole="COORDINATOR" />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

      <Route
        path="/change-initial-password"
        element={
          <ProtectedRoute allowPasswordChangePending>
            <ChangeInitialPasswordPage />
          </ProtectedRoute>
        }
      />

      {/* Field Worker Routes */}
      <Route
        path="/worker"
        element={
          <ProtectedRoute allowedRoles={['FIELD_WORKER']}>
            <WorkerDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/worker/reports"
        element={
          <ProtectedRoute allowedRoles={['FIELD_WORKER']}>
            <WorkerReportsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/worker/create"
        element={
          <ProtectedRoute allowedRoles={['FIELD_WORKER']}>
            <WorkerCreateReportPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/worker/drafts"
        element={
          <ProtectedRoute allowedRoles={['FIELD_WORKER']}>
            <WorkerReportsPage draftsOnly />
          </ProtectedRoute>
        }
      />
      <Route
        path="/worker/sync"
        element={
          <ProtectedRoute allowedRoles={['FIELD_WORKER']}>
            <WorkerSyncPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/worker/notifications"
        element={
          <ProtectedRoute allowedRoles={['FIELD_WORKER']}>
            <WorkerNotificationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/worker/activities"
        element={
          <ProtectedRoute allowedRoles={['FIELD_WORKER']}>
            <WorkerActivitiesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/worker/profile"
        element={
          <ProtectedRoute allowedRoles={['FIELD_WORKER']}>
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/worker/settings"
        element={
          <ProtectedRoute allowedRoles={['FIELD_WORKER']}>
            <SettingsPage />
          </ProtectedRoute>
        }
      />

      {/* Coordinator Routes */}
      <Route
        path="/coordinator"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/team"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorTeamPage title="My Team" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/approvals"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorTeamPage
              initialStatusFilter="PENDING_APPROVAL"
              title="Worker Approvals"
            />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/reports"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorReportsPage title="Team Reports" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/pending"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorReportsPage statusFilter="Submitted" title="Pending Review" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/assigned"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorReportsPage statusFilter="Assigned" title="Assignments" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/in-progress"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorReportsPage statusFilter="In Progress" title="In Progress Reports" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/resolved"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorReportsPage statusFilter="Resolved" title="Resolved Reports" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/rejected"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorReportsPage statusFilter="Rejected" title="Rejected Reports" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/analytics"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorAnalyticsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/activities"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorActivitiesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/profile"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <ProfilePage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/coordinator/settings"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <SettingsPage />
          </ProtectedRoute>
        }
      />

      {/* Administrator Routes */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminDashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/users"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminUsersPage title="User Management" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/approvals"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminUsersPage
              initialStatusFilter="PENDING_APPROVAL"
              title="Account Approvals"
            />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/workers"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminUsersPage roleFilter="FIELD_WORKER" title="Worker Management" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/coordinators"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminUsersPage roleFilter="COORDINATOR" title="Coordinator Management" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/reports"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminReportsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/analytics"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminAnalyticsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/activities"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminActivitiesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/sync"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminSyncPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/health"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminHealthPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/settings"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <SettingsPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeProvider>
        <AuthProvider>
          <SyncProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </SyncProvider>
        </AuthProvider>
      </ThemeProvider>
    </MotionConfig>
  );
}

export default App;
