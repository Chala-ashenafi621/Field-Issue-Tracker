import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  CloudOff,
  Database,
  HardDrive,
  Lock,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  Users,
  Wifi,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ConnectivityBadge } from '../../components/common/ConnectivityBadge';
import {
  FadeSlideUp,
  StaggerContainer,
  StaggerItem,
} from '../../components/ui/MotionPrimitives';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { getHomePathForRole } from '../../routes/ProtectedRoute';
import { dashboardApi } from '../../services/api';

const FEATURES = [
  {
    icon: CloudOff,
    title: 'True Offline Reporting',
    description:
      'Field workers create drafts and submit infrastructure issue reports with zero internet connectivity. Everything persists in IndexedDB across refreshes and restarts.',
  },
  {
    icon: RefreshCw,
    title: 'Idempotent Auto-Sync',
    description:
      'Connectivity probes verify actual backend reachability, automatically sync queued reports with exponential backoff, prevent duplicates via UUIDs, and detect status conflicts.',
  },
  {
    icon: ShieldCheck,
    title: '3-Tier Approval Hierarchy',
    description:
      'Administrators govern Coordinators; approved Coordinators manage only their assigned Field Workers. Pending accounts stay locked until explicitly approved.',
  },
  {
    icon: Lock,
    title: 'Verified Security & Audit',
    description:
      'HTTP-only JWT sessions, bcrypt password hashing, SHA-256 single-use password reset tokens, backend RBAC checks, and full activity history logs.',
  },
];

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Register & Await Approval',
    detail:
      'Coordinators register for Administrator approval; Field Workers select an approved Coordinator and await Coordinator or Administrator approval.',
  },
  {
    step: '02',
    title: 'Capture Offline in the Field',
    detail:
      'Approved workers log water, equipment, safety, or service issues even in remote dead zones. Reports save directly to Dexie/IndexedDB.',
  },
  {
    step: '03',
    title: 'Automatic Synchronization',
    detail:
      'When connectivity returns, the sync engine validates backend health, uploads pending items idempotently to MongoDB, and pulls status updates.',
  },
  {
    step: '04',
    title: 'Coordinate & Resolve',
    detail:
      'Coordinators triage their team’s reports through Submitted → Assigned → In Progress → Resolved while Administrators monitor system-wide health.',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [health, setHealth] = useState<{ status: string; database: string } | null>(null);

  useEffect(() => {
    dashboardApi
      .getHealth()
      .then((h) => setHealth({ status: h.status, database: h.database }))
      .catch(() => setHealth(null));
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Navigation Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 font-bold text-white shadow-sm">
              FT
            </div>
            <div>
              <span className="text-base font-bold text-slate-900 dark:text-white">FieldTrack</span>
              <span className="ml-2 hidden rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-blue-950 dark:text-blue-300 sm:inline">
                NilePixel
              </span>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300 md:flex">
            <a href="#features" className="hover:text-brand-600 dark:hover:text-blue-400">
              Features
            </a>
            <a href="#workflow" className="hover:text-brand-600 dark:hover:text-blue-400">
              How It Works
            </a>
            <a href="#hierarchy" className="hover:text-brand-600 dark:hover:text-blue-400">
              Approval Hierarchy
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ConnectivityBadge />
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>
            {user ? (
              <Link
                to={getHomePathForRole(user.role)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-brand-700"
              >
                Open Dashboard
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-lg px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
                >
                  Register
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Hero Section with subtle animated ambient gradient */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <motion.div
          aria-hidden="true"
          animate={{
            opacity: [0.35, 0.55, 0.35],
            scale: [1, 1.05, 1],
          }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-32 right-0 h-96 w-96 rounded-full bg-gradient-to-br from-brand-500/20 via-indigo-500/10 to-transparent blur-3xl"
        />

        <div className="mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-24">
          <div className="lg:col-span-7">
            <FadeSlideUp>
              <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-brand-700 dark:border-blue-900/60 dark:bg-blue-950/60 dark:text-blue-300">
                <Wifi className="h-3.5 w-3.5" />
                Offline-First Infrastructure Operations Platform
              </span>
            </FadeSlideUp>

            <FadeSlideUp delay={0.08}>
              <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl">
                Reliable Field Issue Tracking, Even When the Network Disappears.
              </h1>
            </FadeSlideUp>

            <FadeSlideUp delay={0.16}>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
                FieldTrack empowers field teams to capture infrastructure failures offline in
                IndexedDB, automatically synchronize to MongoDB when connectivity returns, and govern
                operations through a verified Administrator → Coordinator → Field Worker hierarchy.
              </p>
            </FadeSlideUp>

            <FadeSlideUp delay={0.24}>
              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  to={user ? getHomePathForRole(user.role) : '/register'}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-brand-700"
                >
                  {user ? 'Go to Dashboard' : 'Register Account'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Sign In to Workspace
                </Link>
              </div>
            </FadeSlideUp>
          </div>

          {/* Live System Status Card (real backend probe only) */}
          <div className="lg:col-span-5">
            <FadeSlideUp delay={0.2}>
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center justify-between border-b border-slate-200 pb-4 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      Live Platform Telemetry
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                      API & Offline Engine Ready
                    </p>
                  </div>
                  <Database className="h-5 w-5 text-brand-600" />
                </div>

                <div className="mt-4 space-y-3 text-sm">
                  <div className="flex items-center justify-between rounded-lg bg-white p-3 dark:bg-slate-900">
                    <span className="text-slate-600 dark:text-slate-400">Backend API</span>
                    <span
                      className={`font-semibold ${
                        health?.status === 'ok'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {health ? health.status.toUpperCase() : 'Offline / Probing'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white p-3 dark:bg-slate-900">
                    <span className="text-slate-600 dark:text-slate-400">MongoDB Store</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {health?.database || 'Local IndexedDB Active'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-lg bg-white p-3 dark:bg-slate-900">
                    <span className="text-slate-600 dark:text-slate-400">Local Persistence</span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-brand-600 dark:text-blue-400">
                      <HardDrive className="h-4 w-4" />
                      Dexie IndexedDB PWA
                    </span>
                  </div>
                </div>
              </div>
            </FadeSlideUp>
          </div>
        </div>
      </section>

      {/* Feature Cards */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Engineered for Unreliable Connectivity & Strict Governance
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 sm:text-base">
            Every layer from browser IndexedDB to MongoDB authorization is built for real-world
            field operations.
          </p>
        </div>

        <StaggerContainer className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <StaggerItem
                key={feat.title}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="inline-flex rounded-xl bg-brand-50 p-3 text-brand-600 dark:bg-blue-950/60 dark:text-blue-400">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                  {feat.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {feat.description}
                </p>
              </StaggerItem>
            );
          })}
        </StaggerContainer>
      </section>

      {/* How It Works */}
      <section
        id="workflow"
        className="border-y border-slate-200 bg-white py-16 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            How Offline-to-Cloud Synchronization Works
          </h2>
          <StaggerContainer className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((item) => (
              <StaggerItem
                key={item.step}
                className="rounded-xl border border-slate-200 bg-slate-50 p-5 dark:border-slate-800 dark:bg-slate-950"
              >
                <span className="font-mono text-xs font-bold text-brand-600 dark:text-blue-400">
                  STEP {item.step}
                </span>
                <h3 className="mt-2 text-base font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">{item.detail}</p>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </div>
      </section>

      {/* Role Hierarchy Section */}
      <section id="hierarchy" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Three-Tier Role & Approval Hierarchy
          </h2>
          <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Clear accountability from central administration down to district coordinators and field
            technicians.
          </p>
        </div>

        <StaggerContainer className="mt-10 grid gap-6 lg:grid-cols-3">
          <StaggerItem className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2.5 text-navy-900 dark:text-white">
              <ShieldCheck className="h-5 w-5 text-brand-600" />
              <h3 className="text-base font-bold">1. Administrator</h3>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Approves, rejects, suspends, and manages Coordinators.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Assigns and transfers Field Workers between Coordinator teams.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Monitors all reports, sync logs, audit history, and DB health.
              </li>
            </ul>
          </StaggerItem>

          <StaggerItem className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2.5 text-navy-900 dark:text-white">
              <Users className="h-5 w-5 text-indigo-600" />
              <h3 className="text-base font-bold">2. Coordinator</h3>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Registers publicly as Pending until approved by an Administrator.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Reviews, approves, or rejects Field Workers assigned to their team.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Triages team reports through assignment, progress, and resolution.
              </li>
            </ul>
          </StaggerItem>

          <StaggerItem className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center gap-2.5 text-navy-900 dark:text-white">
              <HardDrive className="h-5 w-5 text-emerald-600" />
              <h3 className="text-base font-bold">3. Field Worker</h3>
            </div>
            <ul className="mt-4 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Selects an approved Coordinator during registration; awaits approval.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Captures drafts and infrastructure reports online or completely offline.
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                Tracks sync queues, retries, and coordinator resolution updates.
              </li>
            </ul>
          </StaggerItem>
        </StaggerContainer>
      </section>

      <footer className="border-t border-slate-200 bg-white py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 sm:flex-row sm:px-6">
          <p>
            <strong>FieldTrack</strong> — Offline Field Issue Tracker (NilePixel Technologies Cohort
            1)
          </p>
          <div className="flex items-center gap-4">
            <Link to="/login" className="hover:underline">
              Sign In
            </Link>
            <Link to="/register" className="hover:underline">
              Register
            </Link>
            <Link to="/forgot-password" className="hover:underline">
              Forgot Password
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
