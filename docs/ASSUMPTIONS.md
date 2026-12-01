# Assumptions and Design Decisions

1. **Offline Authentication Policy**:
   - Fresh login and registration require live backend verification.
   - Once a user authenticates online, minimal non-secret profile metadata (`_id`, `fullName`, `email`, `role`, `accountStatus`, `expiresAt`) is cached in IndexedDB (`cachedUsers`) for `OFFLINE_SESSION_TTL_HOURS` (default: 72 hours).
   - No password hashes or long-lived JWT secrets are stored in `localStorage` or `IndexedDB`.
   - Clicking **Sign out** immediately clears `cachedUsers`, preventing offline re-entry until the next online login.
   - If the backend explicitly returns `401` or `403` during session validation, the cached offline session is immediately purged.
   - Privileged Coordinator transitions and Administrator user management require server verification and are disabled in offline mode.

2. **Coordinator Scope & Draft Privacy**:
   - `Draft` reports are private to the Field Worker who created them; Coordinators only view `Submitted` and downstream workflow reports (`Assigned`, `In Progress`, `Resolved`, `Rejected`, `Reopened`).

3. **Correction & Resubmission of Rejected Reports**:
   - Submitted reports cannot be silently edited. If a Coordinator rejects a report with a mandatory reason, the Field Worker can open the report and use **Correct & Resubmit Report** (`RESUBMIT`), which records a `correctionNote`, transitions `Rejected -> Submitted`, and preserves the prior rejection reason in `statusHistory`.

4. **Standalone vs. Replica Set MongoDB**:
   - Local development often uses a standalone `mongod` instance (which does not support multi-document transactions), whereas MongoDB Atlas uses replica sets. `withOptionalTransaction` dynamically checks topology (`hello` command) so ACID transactions are used whenever supported without breaking standalone local setups.

5. **File Attachments**:
   - Textual infrastructure reports (category, location, description, priority, observation timestamp) are prioritized for reliable low-bandwidth offline synchronization. Photo/binary blob attachments are documented as a future enhancement.
