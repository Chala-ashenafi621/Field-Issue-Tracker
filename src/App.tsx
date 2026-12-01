import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SyncProvider } from './context/SyncContext';
import { ThemeProvider } from './context/ThemeContext';
import { AdminActivitiesPage } from './pages/admin/AdminActivitiesPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminHealthPage } from './pages/admin/AdminHealthPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminSyncPage } from './pages/admin/AdminSyncPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { UnauthorizedPage } from './pages/auth/UnauthorizedPage';
import { ProfilePage } from './pages/common/ProfilePage';
import { SettingsPage } from './pages/common/SettingsPage';
import { CoordinatorActivitiesPage } from './pages/coordinator/CoordinatorActivitiesPage';
import { CoordinatorDashboardPage } from './pages/coordinator/CoordinatorDashboardPage';
import { CoordinatorReportsPage } from './pages/coordinator/CoordinatorReportsPage';
import { WorkerActivitiesPage } from './pages/worker/WorkerActivitiesPage';
import { WorkerCreateReportPage } from './pages/worker/WorkerCreateReportPage';
import { WorkerDashboardPage } from './pages/worker/WorkerDashboardPage';
import { WorkerReportsPage } from './pages/worker/WorkerReportsPage';
import { WorkerSyncPage } from './pages/worker/WorkerSyncPage';
import { getHomePathForRole, ProtectedRoute } from './routes/ProtectedRoute';

function RootRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={getHomePathForRole(user.role)} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/unauthorized" element={<UnauthorizedPage />} />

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
        path="/coordinator/reports"
        element={
          <ProtectedRoute allowedRoles={['COORDINATOR']}>
            <CoordinatorReportsPage title="All Reports" />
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
            <CoordinatorReportsPage statusFilter="Assigned" title="Assigned Reports" />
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
        path="/admin/workers"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminUsersPage roleFilter="FIELD_WORKER" title="Field Workers" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/coordinators"
        element={
          <ProtectedRoute allowedRoles={['ADMIN']}>
            <AdminUsersPage roleFilter="COORDINATOR" title="Coordinators" />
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

      <Route path="*" element={<RootRedirect />} />
    </Routes>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SyncProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </SyncProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;
