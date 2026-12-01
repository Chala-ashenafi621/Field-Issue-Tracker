import {
  Activity,
  BarChart3,
  Bell,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileEdit,
  FilePlus2,
  FileText,
  HardDrive,
  LayoutDashboard,
  RefreshCw,
  Settings,
  ShieldCheck,
  UserCheck,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import type { UserRole } from '../../types';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  end?: boolean;
}

const WORKER_NAV: NavItem[] = [
  { label: 'Overview', to: '/worker', icon: LayoutDashboard, end: true },
  { label: 'Create Report', to: '/worker/create', icon: FilePlus2 },
  { label: 'My Reports', to: '/worker/reports', icon: FileText },
  { label: 'Drafts', to: '/worker/drafts', icon: FileEdit },
  { label: 'Synchronization Status', to: '/worker/sync', icon: RefreshCw },
  { label: 'Notifications', to: '/worker/notifications', icon: Bell },
  { label: 'Profile Settings', to: '/worker/settings', icon: Settings },
];

const COORDINATOR_NAV: NavItem[] = [
  { label: 'Overview', to: '/coordinator', icon: LayoutDashboard, end: true },
  { label: 'My Team', to: '/coordinator/team', icon: Users },
  { label: 'Worker Approvals', to: '/coordinator/approvals', icon: UserCheck },
  { label: 'Team Reports', to: '/coordinator/reports', icon: FileText },
  { label: 'Assignments', to: '/coordinator/assigned', icon: ClipboardList },
  { label: 'Analytics', to: '/coordinator/analytics', icon: BarChart3 },
  { label: 'Activity History', to: '/coordinator/activities', icon: Activity },
  { label: 'Settings', to: '/coordinator/settings', icon: Settings },
];

const ADMIN_NAV: NavItem[] = [
  { label: 'Overview', to: '/admin', icon: LayoutDashboard, end: true },
  { label: 'Coordinator Management', to: '/admin/coordinators', icon: ShieldCheck },
  { label: 'Worker Management', to: '/admin/workers', icon: HardDrive },
  { label: 'Account Approvals', to: '/admin/approvals', icon: UserCheck },
  { label: 'All Reports', to: '/admin/reports', icon: FileText },
  { label: 'Analytics', to: '/admin/analytics', icon: BarChart3 },
  { label: 'Synchronization Monitoring', to: '/admin/sync', icon: RefreshCw },
  { label: 'Activity Logs', to: '/admin/activities', icon: Activity },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
];

export function getNavForRole(role: UserRole): NavItem[] {
  if (role === 'ADMIN') return ADMIN_NAV;
  if (role === 'COORDINATOR') return COORDINATOR_NAV;
  return WORKER_NAV;
}

export function Sidebar({
  role,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: {
  role: UserRole;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const navItems = getNavForRole(role);

  const navContent = (
    <div className="flex h-full flex-col bg-navy-900 text-slate-200">
      <div className="flex h-16 items-center justify-between border-b border-navy-800 px-4">
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-indigo-600 font-bold text-white shadow-sm">
            FT
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">FieldTrack</p>
              <p className="truncate text-[11px] text-slate-400">NilePixel Ops</p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          className="hidden rounded-lg p-1.5 text-slate-400 hover:bg-navy-800 hover:text-white lg:inline-flex"
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2.5 py-4" aria-label="Primary navigation">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={onCloseMobile}
              title={collapsed ? item.label : undefined}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-brand-600 text-white shadow-sm'
                    : 'text-slate-300 hover:bg-navy-800 hover:text-white'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </NavLink>
          );
        })}
      </nav>

      <div className="border-t border-navy-800 p-3 text-xs text-slate-400">
        {!collapsed ? (
          <p className="truncate">FieldTrack Offline PWA</p>
        ) : (
          <p className="text-center font-mono">FT</p>
        )}
      </div>
    </div>
  );

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 transition-all duration-200 lg:static lg:z-auto ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'w-[72px]' : 'w-64'}`}
      >
        {navContent}
      </aside>
    </>
  );
}
