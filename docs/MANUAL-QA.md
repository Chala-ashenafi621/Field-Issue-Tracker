# Manual QA Checklist

Use this checklist before project defense or deployment:

## 1. Environment & Seeding
- [ ] Copy `.env.example` to `.env` and configure `MONGODB_URI` and `JWT_SECRET`.
- [ ] Start MongoDB locally or configure MongoDB Atlas URI.
- [ ] Run `npm run seed` and confirm 1 Admin, 1 Coordinator, 2 Field Workers, and 6 sample reports are created.
- [ ] Run `npm run dev` and verify frontend (`http://localhost:5173`) and backend (`http://localhost:5000`) both start cleanly.

## 2. Role Authentication & Dashboards
- [ ] Log in as **Field Worker** (`amina.worker@nilepixel.local`) -> verify redirect to `/worker` and worker-only navigation.
- [ ] Try visiting `/admin` or `/coordinator` while logged in as Field Worker -> verify redirect to `/unauthorized` and backend returns `403`.
- [ ] Log in as **Coordinator** (`coordinator@nilepixel.local`) -> verify `/coordinator` charts and reports exclude private `Draft` reports.
- [ ] Log in as **Administrator** (`admin@nilepixel.local`) -> verify `/admin` user management, system health, and sync monitoring.
- [ ] Register a new account via `/register` -> verify account is created strictly as `FIELD_WORKER`.

## 3. Offline Creation & Automatic Synchronization
- [ ] Log in as Field Worker while online.
- [ ] Open Chrome DevTools -> Network -> toggle **Offline**.
- [ ] Confirm topbar badge updates to **Offline**.
- [ ] Create a new report and save one as **Draft** and another as **Submitted**.
- [ ] Refresh the browser tab (`F5`) and close/reopen the tab while still offline -> confirm cached session restores and both reports remain visible in `My Reports` / `Drafts` with `Pending Sync`.
- [ ] Restore network to **Online** -> confirm badge transitions `Connecting` -> `Online`, automatic sync runs, and both reports transition to `Synced` and appear in MongoDB.

## 4. Conflict & Workflow Validation
- [ ] While Field Worker has a report offline, have Coordinator assign/update the report status online.
- [ ] Bring Field Worker back online with an outdated edit -> confirm conflict notice appears and Coordinator's server status is preserved.
- [ ] Have Coordinator reject a submitted report with a mandatory reason -> have Field Worker open it and click **Correct & Resubmit Report**.
- [ ] Verify Light Mode and Dark Mode toggle and responsive layout on mobile viewport (`375px`).
