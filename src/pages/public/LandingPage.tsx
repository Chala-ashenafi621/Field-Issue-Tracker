import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bell,
  Camera,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Database,
  Globe,
  HardDrive,
  Menu,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  Wifi,
  X,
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
    title: 'Offline Issue Reporting',
    description:
      'Create drafts and submit infrastructure reports in zero-signal zones with durable Dexie/IndexedDB persistence.',
  },
  {
    icon: Globe,
    title: 'Online Issue Tracking',
    description:
      'Review live server-backed dashboards, filter by priority or category, and monitor field progress across teams.',
  },
  {
    icon: RefreshCw,
    title: 'Automatic Data Synchronization',
    description:
      'Health-probed connectivity automatically pushes queued reports to PostgreSQL with UUID idempotency and backoff.',
  },
  {
    icon: UserCheck,
    title: 'Issue Assignment',
    description:
      'Coordinators triage incoming field submissions and assign issues across approved team workflows.',
  },
  {
    icon: ClipboardCheck,
    title: 'Report Status Monitoring',
    description:
      'Strict lifecycle validation from Draft and Submitted through Assigned, In Progress, Resolved, or Rejected.',
  },
  {
    icon: Camera,
    title: 'Photo and Location Attachments',
    description:
      'Capture compressed site photos and exact location identifiers offline alongside every field report.',
  },
  {
    icon: Bell,
    title: 'Notifications and Activity History',
    description:
      'Every submission, sync event, approval, rejection, and status change is recorded in an immutable audit trail.',
  },
  {
    icon: BarChart3,
    title: 'Analytics and Reports',
    description:
      'Visual charts surface category hotspots, critical priorities, team resolution throughput, and sync health.',
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Report an Issue',
    detail:
      'Field workers log a title, category, priority, location, and compressed site photo right from the field.',
  },
  {
    step: '02',
    title: 'Save Locally or Submit Online',
    detail:
      'Reports write immediately to IndexedDB with a stable UUID—remaining safe across refreshes or restarts.',
  },
  {
    step: '03',
    title: 'Synchronize and Assign',
    detail:
      'When connectivity returns, pending reports upload automatically to PostgreSQL and enter the Coordinator queue.',
  },
  {
    step: '04',
    title: 'Track Until Resolution',
    detail:
      'Coordinators manage progress to resolution while Administrators oversee system-wide performance and approvals.',
  },
];

const FAQS = [
  {
    q: 'How does offline reporting work if the internet cuts out mid-shift?',
    a: 'Every report receives a stable UUID and is written directly to IndexedDB via Dexie.js before any network call. Even if you close or refresh the browser, your drafts and pending submissions stay safe locally.',
  },
  {
    q: 'How does FieldTrack avoid duplicate reports during unstable connections?',
    a: 'The PostgreSQL reports table enforces a unique index on each report’s local_id UUID. If a network drop interrupts synchronization and the client retries, the backend detects the existing record and returns an idempotent confirmation without duplicating data.',
  },
  {
    q: 'How does the account approval hierarchy work?',
    a: 'FieldTrack follows an Administrator → Coordinators → Field Workers hierarchy. Coordinators register as Pending Approval until an Administrator approves them. Field Workers select an approved Coordinator during registration and await approval from their assigned Coordinator or an Administrator.',
  },
  {
    q: 'What are the differences between Field Worker, Coordinator, and Administrator roles?',
    a: 'Field Workers capture and track their own reports online or offline. Coordinators approve workers on their own team and triage team reports. Administrators approve Coordinators, transfer workers between teams, and monitor platform-wide sync health and audit logs.',
  },
  {
    q: 'Can Coordinators see or modify reports from another Coordinator’s team?',
    a: 'No. Backend authorization strictly scopes Coordinator queries and mutations to workers assigned to their own team, unless reassigned by an Administrator.',
  },
];

const HERO_SAMPLE_REPORTS = [
  {
    title: 'Borehole #4 Hand-Pump Seal',
    loc: 'Sector North',
    priority: 'Critical',
    status: 'In Progress',
    sync: 'Synchronized',
  },
  {
    title: 'Clinic Solar Inverter Crack',
    loc: 'Kibera Substation',
    priority: 'High',
    status: 'Assigned',
    sync: 'Synchronized',
  },
  {
    title: 'Feeder Line B Breaker Trip',
    loc: 'East Market',
    priority: 'Medium',
    status: 'Submitted',
    sync: 'Pending Sync',
  },
];

export function LandingPage() {
  const { user } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [demoMode, setDemoMode] = useState<'offline' | 'syncing' | 'online'>('offline');
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [health, setHealth] = useState<{ status: string; database: string } | null>(null);

  useEffect(() => {
    dashboardApi
      .getHealth()
      .then((h) => setHealth({ status: h.status, database: h.database }))
      .catch(() => setHealth(null));
  }, []);

  const triggerSyncDemo = () => {
    if (demoMode === 'online') {
      setDemoMode('offline');
      return;
    }
    setDemoMode('syncing');
    window.setTimeout(() => setDemoMode('online'), 900);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-900/90">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-navy-900 via-brand-600 to-indigo-600 font-bold text-white shadow-sm">
              FT
            </div>
            <div>
              <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
                FieldTrack
              </span>
              <span className="ml-2 hidden rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-blue-950 dark:text-blue-300 sm:inline">
                Works Online & Offline
              </span>
            </div>
          </Link>

          <nav
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300 lg:flex"
            aria-label="Landing navigation"
          >
            <a href="#features" className="transition-colors hover:text-brand-600 dark:hover:text-blue-400">
              Features
            </a>
            <a href="#how-it-works" className="transition-colors hover:text-brand-600 dark:hover:text-blue-400">
              How It Works
            </a>
            <a href="#offline-demo" className="transition-colors hover:text-brand-600 dark:hover:text-blue-400">
              Offline Sync
            </a>
            <a href="#benefits" className="transition-colors hover:text-brand-600 dark:hover:text-blue-400">
              Roles
            </a>
            <a href="#faq" className="transition-colors hover:text-brand-600 dark:hover:text-blue-400">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden sm:block">
              <ConnectivityBadge />
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden items-center gap-2 md:flex">
              {user ? (
                <Link
                  to={getHomePathForRole(user.role)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-brand-700"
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
                    className="rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-navy-800 dark:bg-brand-600 dark:hover:bg-brand-700"
                  >
                    Get Started
                  </Link>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 md:hidden"
              aria-label="Toggle mobile menu"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Responsive Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden border-t border-slate-200 bg-white px-4 py-4 dark:border-slate-800 dark:bg-slate-900 md:hidden"
            >
              <div className="flex flex-col gap-3 text-sm font-medium">
                <a href="#features" onClick={() => setMobileMenuOpen(false)}>
                  Features
                </a>
                <a href="#how-it-works" onClick={() => setMobileMenuOpen(false)}>
                  How It Works
                </a>
                <a href="#offline-demo" onClick={() => setMobileMenuOpen(false)}>
                  Offline & Online Sync
                </a>
                <a href="#faq" onClick={() => setMobileMenuOpen(false)}>
                  FAQ
                </a>
                <div className="flex gap-2 pt-2">
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 rounded-lg border border-slate-300 py-2 text-center text-xs font-semibold dark:border-slate-700"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 rounded-lg bg-brand-600 py-2 text-center text-xs font-semibold text-white"
                  >
                    Get Started
                  </Link>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* A. Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.28, 0.48, 0.28], x: [0, 18, 0], y: [0, -12, 0] }}
          transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -top-28 right-0 h-[28rem] w-[28rem] rounded-full bg-gradient-to-br from-blue-500/20 via-indigo-500/15 to-purple-500/20 blur-3xl"
        />
        <motion.div
          aria-hidden="true"
          animate={{ opacity: [0.18, 0.32, 0.18] }}
          transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
          className="pointer-events-none absolute -bottom-24 left-0 h-80 w-80 rounded-full bg-gradient-to-tr from-brand-500/15 via-purple-500/10 to-transparent blur-3xl"
        />

        <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-24">
          <div className="lg:col-span-6">
            <FadeSlideUp>
              <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-gradient-to-r from-blue-50 to-purple-50 px-3.5 py-1 text-xs font-semibold text-indigo-800 dark:border-indigo-900/60 dark:from-blue-950/60 dark:to-purple-950/60 dark:text-indigo-200">
                <Wifi className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Works Online & Offline
              </span>
            </FadeSlideUp>

            <FadeSlideUp delay={0.07}>
              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:text-[3.35rem] lg:leading-[1.1]">
                Field Issues.{' '}
                <span className="bg-gradient-to-r from-brand-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">
                  Reported, Tracked, Resolved.
                </span>
              </h1>
            </FadeSlideUp>

            <FadeSlideUp delay={0.14}>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-600 dark:text-slate-300 sm:text-lg">
                Stay connected to your field operations. Report issues online or offline, track
                progress in real time, and keep your team moving wherever work takes you.
              </p>
            </FadeSlideUp>

            <FadeSlideUp delay={0.21}>
              <div className="mt-8 flex flex-wrap items-center gap-3">
                <Link
                  to={user ? getHomePathForRole(user.role) : '/register'}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-indigo-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5 hover:from-brand-700 hover:to-indigo-700"
                >
                  {user ? 'Open Dashboard' : 'Get Started'}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Explore Features
                </a>
                <Link
                  to="/login"
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-3 text-sm font-semibold text-navy-900 hover:bg-slate-100 dark:text-blue-300 dark:hover:bg-slate-800"
                >
                  Sign In
                </Link>
              </div>
            </FadeSlideUp>

            <FadeSlideUp delay={0.28}>
              <div className="mt-6 flex flex-wrap items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-brand-600" />
                  Backend API: {health ? `${health.status} (${health.database})` : 'Probing / Offline Ready'}
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1.5">
                  <HardDrive className="h-3.5 w-3.5 text-indigo-600" />
                  IndexedDB + PostgreSQL Persistence
                </span>
              </div>
            </FadeSlideUp>
          </div>

          {/* Right Side: Floating Realistic Hero Dashboard Preview (Sample Illustration) */}
          <div className="lg:col-span-6">
            <FadeSlideUp delay={0.18}>
              <motion.div
                animate={{ y: [0, -6, 0] }}
                transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-5 shadow-xl dark:border-slate-800 dark:bg-slate-950"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3.5 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      Sample Workspace Preview
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      <Wifi className="h-3 w-3" />
                      Online
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-medium text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                      <RefreshCw className="h-3 w-3" />
                      Auto-Sync Ready
                    </span>
                  </div>
                </div>

                {/* 4 KPI Summary Cards */}
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: 'Total Issues', val: '128', tone: 'text-slate-900 dark:text-white' },
                    { label: 'Pending', val: '14', tone: 'text-amber-600 dark:text-amber-400' },
                    { label: 'In Progress', val: '29', tone: 'text-brand-600 dark:text-blue-400' },
                    { label: 'Resolved', val: '85', tone: 'text-emerald-600 dark:text-emerald-400' },
                  ].map((kpi) => (
                    <div
                      key={kpi.label}
                      className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
                    >
                      <p className="text-[11px] font-medium text-slate-500">{kpi.label}</p>
                      <p className={`mt-1 text-xl font-bold ${kpi.tone}`}>{kpi.val}</p>
                    </div>
                  ))}
                </div>

                {/* Recent Field Reports Sample */}
                <div className="mt-4 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900">
                  <div className="mb-2.5 flex items-center justify-between text-xs font-semibold text-slate-500">
                    <span>RECENT FIELD REPORTS (ILLUSTRATION)</span>
                    <span>SYNC STATE</span>
                  </div>
                  <div className="space-y-2.5">
                    {HERO_SAMPLE_REPORTS.map((r) => (
                      <div
                        key={r.title}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950/60"
                      >
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{r.title}</p>
                          <p className="text-[11px] text-slate-500">{r.loc}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              r.priority === 'Critical'
                                ? 'bg-rose-100 text-rose-700'
                                : r.priority === 'High'
                                  ? 'bg-orange-100 text-orange-700'
                                  : 'bg-blue-100 text-blue-700'
                            }`}
                          >
                            {r.priority}
                          </span>
                          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-medium text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                            {r.status}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                              r.sync === 'Synchronized'
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            }`}
                          >
                            {r.sync}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </motion.div>
            </FadeSlideUp>
          </div>
        </div>
      </section>

      {/* B. Features Section (8 Feature Cards) */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <FadeSlideUp className="max-w-2xl">
          <span className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-blue-400">
            Platform Capabilities
          </span>
          <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Everything Field Teams Need, Online or Offline
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 sm:text-base">
            Built to capture field evidence reliably, synchronize automatically without duplicates,
            and enforce clear team accountability.
          </p>
        </FadeSlideUp>

        <StaggerContainer className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <StaggerItem
                key={feat.title}
                className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-1 hover:border-brand-500/40 hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div className="inline-flex rounded-xl bg-gradient-to-br from-blue-50 to-indigo-50 p-3 text-brand-600 transition-transform group-hover:scale-105 dark:from-blue-950/60 dark:to-indigo-950/60 dark:text-blue-400">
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

      {/* C. How It Works (4 Visual Steps) */}
      <section
        id="how-it-works"
        className="border-y border-slate-200 bg-white py-20 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <FadeSlideUp className="max-w-2xl">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Workflow
            </span>
            <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
              How FieldTrack Moves Issues from Field to Resolution
            </h2>
          </FadeSlideUp>

          <StaggerContainer className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item) => (
              <StaggerItem
                key={item.step}
                className="rounded-2xl border border-slate-200 bg-slate-50 p-6 dark:border-slate-800 dark:bg-slate-950"
              >
                <span className="inline-flex rounded-lg bg-navy-900 px-2.5 py-1 font-mono text-xs font-bold text-white dark:bg-brand-600">
                  STEP {item.step}
                </span>
                <h3 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {item.detail}
                </p>
              </StaggerItem>
            ))}
          </StaggerContainer>
        </div>
      </section>

      {/* D. Offline and Online Demonstration */}
      <section id="offline-demo" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <FadeSlideUp>
              <span className="text-xs font-bold uppercase tracking-wider text-brand-600 dark:text-blue-400">
                Offline-First Architecture
              </span>
              <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
                Seamless Transition from Offline Capture to Cloud Sync
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                Inspect how FieldTrack protects worker data in IndexedDB while disconnected and
                automatically confirms synchronization the moment backend connectivity returns.
              </p>

              <button
                type="button"
                onClick={triggerSyncDemo}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-navy-800 dark:bg-brand-600 dark:hover:bg-brand-700"
              >
                <RefreshCw className={`h-4 w-4 ${demoMode === 'syncing' ? 'animate-spin' : ''}`} />
                {demoMode === 'offline'
                  ? 'Simulate Connectivity Return'
                  : demoMode === 'syncing'
                    ? 'Synchronizing...'
                    : 'Reset to Offline Mode'}
              </button>
            </FadeSlideUp>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:col-span-7">
            <div
              className={`rounded-2xl border p-6 transition-all ${
                demoMode === 'offline'
                  ? 'border-amber-300 bg-amber-50/60 shadow-md dark:border-amber-800 dark:bg-amber-950/30'
                  : 'border-slate-200 bg-white opacity-75 dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-amber-800 dark:text-amber-300">
                  <CloudOff className="h-4 w-4" />
                  Offline Mode
                </span>
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:bg-amber-900/60 dark:text-amber-200">
                  Pending Synchronization
                </span>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  Worker creates report with local UUID
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  Stored persistently in IndexedDB (Dexie.js)
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  Survives page refresh or browser restart
                </li>
              </ul>
            </div>

            <div
              className={`rounded-2xl border p-6 transition-all ${
                demoMode === 'online'
                  ? 'border-emerald-300 bg-emerald-50/60 shadow-md dark:border-emerald-800 dark:bg-emerald-950/30'
                  : 'border-slate-200 bg-white opacity-75 dark:border-slate-800 dark:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-700 dark:text-emerald-300">
                  <Cloud className="h-4 w-4" />
                  Online Mode
                </span>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200">
                  {demoMode === 'syncing' ? 'Syncing...' : 'Synchronized'}
                </span>
              </div>
              <ul className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  API health probe detects available backend
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  Pending queue uploads idempotently to PostgreSQL
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  Server confirms and updates status to Synchronized
                </li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* E. Application Interface Preview */}
      <section className="border-y border-slate-200 bg-white py-20 dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <FadeSlideUp className="text-center">
            <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Operations Console
            </span>
            <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
              Designed for Fast Triage & Full Visibility
            </h2>
          </FadeSlideUp>

          <FadeSlideUp delay={0.1} className="mt-10">
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-6 shadow-sm dark:border-slate-800 dark:bg-slate-950">
              <div className="grid gap-6 lg:grid-cols-3">
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 lg:col-span-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Issue Management Queue Preview
                  </h3>
                  <div className="mt-3 divide-y divide-slate-100 text-xs dark:divide-slate-800">
                    {HERO_SAMPLE_REPORTS.map((row) => (
                      <div key={row.title} className="flex items-center justify-between py-2.5">
                        <div>
                          <p className="font-semibold text-slate-900 dark:text-white">{row.title}</p>
                          <p className="text-slate-500">{row.loc}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 font-medium dark:bg-slate-800">
                            {row.priority}
                          </span>
                          <span className="rounded-full bg-blue-50 px-2 py-0.5 font-medium text-blue-700 dark:bg-blue-950 dark:text-blue-300">
                            {row.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <Activity className="h-4 w-4 text-brand-600" />
                      Recent Activity Feed
                    </div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                      Coordinator approved worker registration and assigned Borehole #4 seal repair.
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                    <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                      <Users className="h-4 w-4 text-indigo-600" />
                      Team Governance
                    </div>
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">
                      Role-isolated dashboards ensure each Coordinator manages only their approved
                      team.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </FadeSlideUp>
        </div>
      </section>

      {/* F. Benefits Section */}
      <section id="benefits" className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <FadeSlideUp className="text-center">
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Built for Every Layer of Field Operations
          </h2>
        </FadeSlideUp>

        <StaggerContainer className="mt-10 grid gap-6 lg:grid-cols-3">
          <StaggerItem className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="inline-flex rounded-xl bg-blue-50 p-3 text-brand-600 dark:bg-blue-950/60 dark:text-blue-400">
              <HardDrive className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
              For Field Workers
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Never lose inspection data in dead zones. Save drafts, attach site photos, submit
              offline, and track sync & resolution updates automatically.
            </p>
          </StaggerItem>

          <StaggerItem className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="inline-flex rounded-xl bg-indigo-50 p-3 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-400">
              <Users className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
              For Coordinators
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Approve workers joining your team, triage incoming team reports, enforce mandatory
              rejection reasons, and monitor resolution progress cleanly.
            </p>
          </StaggerItem>

          <StaggerItem className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="inline-flex rounded-xl bg-purple-50 p-3 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-slate-900 dark:text-white">
              For Administrators
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Approve Coordinators, assign or transfer Field Workers across teams, suspend unsafe
              accounts, and inspect global sync logs and PostgreSQL health.
            </p>
          </StaggerItem>
        </StaggerContainer>
      </section>

      {/* G. Frequently Asked Questions */}
      <section
        id="faq"
        className="border-t border-slate-200 bg-white py-20 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <h2 className="text-center text-2xl font-bold text-slate-900 dark:text-white sm:text-3xl">
            Frequently Asked Questions
          </h2>
          <div className="mt-8 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950"
                >
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-900 dark:text-white"
                  >
                    <span>{item.q}</span>
                    <ChevronDown
                      className={`h-4 w-4 shrink-0 transition-transform ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden px-5 pb-4 text-sm text-slate-600 dark:text-slate-400"
                      >
                        {item.a}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* H. Final CTA */}
      <section className="bg-gradient-to-br from-navy-900 via-navy-800 to-indigo-950 py-20 text-white">
        <div className="mx-auto max-w-4xl px-4 text-center sm:px-6">
          <FadeSlideUp>
            <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
              Keep Your Field Operations Moving.
            </h2>
            <p className="mx-auto mt-4 max-w-2xl text-base text-slate-300">
              Report issues, manage your teams, and track every resolution—even when connectivity is
              unavailable.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                to={user ? getHomePathForRole(user.role) : '/register'}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-brand-500"
              >
                Get Started
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center rounded-xl border border-slate-600 px-6 py-3 text-sm font-semibold text-white hover:bg-white/10"
              >
                Sign In
              </Link>
            </div>
          </FadeSlideUp>
        </div>
      </section>

      {/* I. Footer */}
      <footer className="border-t border-slate-200 bg-white py-10 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 text-sm text-slate-600 dark:text-slate-400 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
          <div>
            <p className="text-base font-bold text-slate-900 dark:text-white">FieldTrack</p>
            <p className="mt-2 text-xs leading-relaxed">
              Offline-First Infrastructure Issue Tracking Platform engineered for NilePixel
              Technologies Cohort 1.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">Platform</p>
            <ul className="mt-2 space-y-1.5 text-xs">
              <li>
                <a href="#features" className="hover:underline">
                  Features
                </a>
              </li>
              <li>
                <a href="#how-it-works" className="hover:underline">
                  How It Works
                </a>
              </li>
              <li>
                <a href="#offline-demo" className="hover:underline">
                  Offline Synchronization
                </a>
              </li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">Access</p>
            <ul className="mt-2 space-y-1.5 text-xs">
              <li>
                <Link to="/login" className="hover:underline">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register/worker" className="hover:underline">
                  Field Worker Registration
                </Link>
              </li>
              <li>
                <Link to="/register/coordinator" className="hover:underline">
                  Coordinator Registration
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-white">Contact</p>
            <p className="mt-2 text-xs">NilePixel Technologies — Cohort 1</p>
            <p className="mt-1 text-xs">support@fieldtrack.local</p>
            <p className="mt-3 text-[11px] text-slate-400">
              © {new Date().getFullYear()} FieldTrack. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
