# Demo rebuild integration audit

## Source of truth
- User-approved visual reference: `Tamilan Careers – டெமோ வெப்சைட்.html` (133,523 characters; 179,688 bytes).
- Preserve its Tamil copy, layout, typography, colour system, dark theme, mobile navigation, animations, cards, menus and route names.
- Do not publish this file unchanged: it is a browser-only prototype, not a production application.

## Route inventory
`home`, `search`, `govt`, `qual`, `dept`, `state`, `private`, `intl`, `job`, `seeker`, `employer`, `admin`, `superadmin`, `roadmap`, `about`, `contact`, `privacy`, `terms`, `disclaimer`.

## Prototype-only behaviour to replace
- In-memory state is reset on reload; there is no Supabase client or persistent backend in the demo.
- Seeded job/company/candidate records are illustrative and must not be represented as real openings or verified employers.
- Demo usernames/passwords and the client-side Super Admin gate must be removed entirely.
- Demo auto-publisher, notifications, backup, approvals, candidate contact, and application flows are simulations; never show a success message until a real server operation succeeds.
- Placeholder application URLs and sample AdSense/analytics identifiers must not be published.
- Keep the UI components and user-facing copy while replacing only the data/auth/action layer.

## Reference reconciliation
- The existing open PR #115 preview is a different layout and is not the user-uploaded HTML reference. It must not be substituted for the approved file.
- The uploaded reference is 133,523 bytes with 955 lines and one inline application script. Its Tamil labels, typography, colour system, responsive navigation, route names and animation must be preserved in the eventual integration.
- The reference contains illustrative job/employer/seeker records, plaintext demo passwords, a client-side Super Admin gate, simulated auto-posting, and placeholder analytics/AdSense settings. None of those are production-safe and must be replaced or disabled before publishing.

## Current production backend foundation
The active Supabase project currently has these RLS-enabled public tables:
- `profiles`: user profile basics.
- `employers`: company records with owner and verification status.
- `jobs`: public job records and official-source URLs.
- `job_applications`, `saved_jobs`, `notifications`.
- `admin_roles`, `site_settings`, `audit_logs`.

Current access rules require verified employers to submit jobs; employer-created jobs remain draft/pending, and admins publish. Admin role assignments currently have not been configured. Never infer or bootstrap the Super Admin account from a guessed email.

## Integration mapping
- Seeker sign-in/registration: Supabase Auth; profile rows are created by the Auth trigger.
- Employer registration: Supabase Auth plus a pending employer record; verification remains an admin-controlled workflow.
- Public listings and job detail pages: published rows from `jobs`.
- Save/apply: `saved_jobs` and `job_applications`.
- Alerts: `notifications`.
- Admin access: server-side role check against `admin_roles`; never trust user-editable metadata or browser state.
- Settings and audit history: `site_settings` and `audit_logs`.

## Required work before production
1. [Partially completed] Added profile, employer and job fields required by the demo through migration `20261219114432_extend_demo_portal_profile_job_fields`; finish mapping every form field before UI integration.
2. Record the manually-created foundation schema as reproducible migrations; current database schema and migration history are not yet aligned. The three follow-up hardening/extension migrations are now stored in this branch, but the original nine-table foundation SQL still needs a canonical baseline.
3. [Completed in Supabase] Restrict application updates to the status column; applicants may only withdraw active applications, employers may perform allowed review transitions, and admins retain privileged review. Verified the column grants and trigger.
4. [Backend adapter expanded] `assets/js/tc-demo-backend.js` now covers Supabase Auth, profiles, employers, published jobs, employer job lists, applications, saved jobs, notifications, employer verification requests, private document uploads, resume uploads and site settings. The exact uploaded HTML UI is not yet wired to this adapter; email-confirmation and authenticated end-to-end flows remain unverified.
5. [Pending owner input] Configure the intended Super Admin identity explicitly; no admin role is currently assigned. Admin checks now separate `super_admin`/`admin` from `govt_editor` and `job_editor`, with category-scoped job access.
6. Run mobile/desktop browser tests, RLS tests, auth tests, route checks, and a production smoke test before merging to `main`.

## Completed backend hardening in this rebuild
- Applied migration `20261219114327_restrict_public_table_grants`: removed blanket `anon`/`authenticated` table grants and restored only required per-table privileges. Verified `anon` has read-only access to `jobs` and no access to private account/application tables.
- Applied migration `20261219114352_secure_job_application_status_updates`: authenticated clients can update only `job_applications.status`; a trigger enforces applicant withdrawal and employer review transitions. Verified table-level UPDATE is revoked, status-column UPDATE is granted, and a temporary transaction test confirmed allowed withdrawal and rejected invalid status transitions.
- Applied migration `20261219114432_extend_demo_portal_profile_job_fields`: added registration, employer-verification and job-detail fields without deleting existing rows.
- Applied migration `20261219114455_capture_registration_profile_metadata`: Auth signup trigger now captures supported seeker profile fields from signup metadata.
- Applied migration `20261219114620_scope_admin_job_permissions`: only `super_admin`/`admin` receive full administration; government and private/international editors are scoped to their categories.
- Applied migration `20261219114703_restore_employer_verification_storage_access`: added an RLS-protected employer verification request workflow and repaired the existing private document-storage policy so it uses the current `employers` table rather than removed legacy tables.
- Added resume and company-verification document upload helpers to the adapter, matching the existing private bucket rules and file-size limits. GitHub Actions Node syntax check passed after the adapter updates.

## Deployment rule
This branch is a staging workspace. Do not merge or deploy to `main` until all demo routes work with real backend data and the security checks pass. Preserve the custom-domain `CNAME` file and the existing live-site safeguards.


## Latest continuation checkpoint
- Extended the Supabase adapter with employer job listings, employer application review, role-scoped job status changes, application status transitions, and Super Admin site-setting reads/writes.
- Publication status changes now set or clear `published_at`; removed a browser delete method because the current RLS model intentionally does not grant direct job deletion.
- Added `tests/demo-backend-adapter.test.js` covering Auth/session roles, published-only job reads, user-scoped saved/application data, employer/admin operation presence, and absence of demo credentials/service-role secrets.
- GitHub Actions backend adapter syntax and contract tests passed on commit `430faa654612ecb3ac104713a71ec75fa7b5a894` (run 50484110933 for the subsequent workflow commit `33ce4d8bdc2c48e62853f745321f7c6af375fd56` completed successfully).
- A further correction to publication timestamps and removal of unsupported delete action is committed as `5e6b4eb23b144563320652c1bfcd724ab82928a7`; validation is being rerun.
- No frontend integration, merge to `main`, or live deployment has been performed. The current `main/index.html` remains the blank 194-byte shell; the full website must not be represented as restored.


## Frontend integration checkpoint — 2026-12-19
- Staging homepage now uses the supplied Tamil demo UI structure, visual system, animations, responsive navigation, and route design.
- Removed fake seeded jobs, sample candidate/employer/admin accounts, demo login passwords, and the browser-only Super Admin challenge gate.
- Added a Supabase frontend bridge for sign-in, seeker registration, employer registration, job posting, published-job reads, saved jobs, applications, logout, and job status transitions.
- Public ad slots are disabled while AdSense approval is pending. Unsupported server-dependent features are disabled rather than reporting fake success.
- Added frontend bridge contract tests and expanded CI for HTML inline JavaScript, backend adapter, frontend bridge, and both test suites.
- No merge to main and no live deployment. Remaining: browser visual regression, real Supabase role tests, employer document verification, profile editing, notifications/complaints/backup/settings APIs, and secure server worker for automated job discovery.


## Security and data-integrity follow-up — 2026-12-19
- Confirmed the live Supabase project is healthy and the public tables have RLS enabled. The current `profiles_select` policy exposes profile rows only to the owner or an admin.
- Kept that policy intact. The employer application feed no longer joins private applicant profiles; candidate search/contact remains disabled until a consent-scoped access path is implemented.
- Employer registration now submits the supplied registration/license document through the existing private verification bucket workflow when a file is provided. Employer job/application views use the authenticated employer's RLS scope.
- Removed sample visitor metrics and changed the Super Admin analytics panel to state that real Analytics integration is still pending.
- Confirmed all four CSS blocks in the staging HTML are byte-for-byte identical to the uploaded reference (22,627 CSS characters). Demo passwords, fake seeded job listings, browser-only gate hashes, and placeholder AdSense/GA IDs are absent from the staging HTML.
- GitHub Actions run `50493740062` completed successfully on the frontend privacy/analytics UI update: backend syntax, bridge syntax, inline HTML JavaScript, and both contract test suites passed. No production deployment or main-branch merge has occurred.


## User job-alert preferences — 2026-12-19
- Added `tc_job_alert_preferences` for per-user state, qualification, and selected channels (`wa`, `mail`, `push`). RLS is enabled with owner-only SELECT/INSERT/UPDATE/DELETE policies; verified directly in the active Supabase project.
- Added authenticated adapter methods to read and upsert the signed-in user's preferences. Channel values are allow-listed in the browser adapter and constrained again in PostgreSQL.
- Connected the existing Tamil seeker alert form to save those preferences and reload them into the form with the previously selected state, qualification, and channels. The UI explicitly says provider delivery is a separate integration; it does not claim WhatsApp/email/push messages were sent.
- Added backend and frontend contract coverage. GitHub Actions run `50494040359` completed successfully, including Supabase adapter syntax, frontend bridge syntax, approved HTML inline JavaScript syntax, and both contract test suites. Production deployment remains blocked pending full end-to-end and visual verification.


## Seeker profile editing — 2026-12-19
- Added a Tamil "Edit profile" tab to the existing seeker dashboard. It edits name, phone, city, pincode, date of birth, gender, marital status, state, qualification, experience, skills, job preferences and passport availability.
- Form submission uses the authenticated `updateProfile` adapter and updates the in-memory dashboard only after Supabase confirms the update. Profile RLS remains owner/admin-only; no policy was weakened.
- Checked the live `profiles` table schema before wiring fields. Skills are stored as a PostgreSQL text array and are normalized to/from comma-separated form in the UI.
- Added frontend contract coverage. GitHub Actions run `50494671201` completed successfully: both JS syntax checks, inline HTML JS syntax, and backend/frontend contract suites passed.
- Browser-level interaction and exact visual comparison are still outstanding; no production deployment.

- Employer verification review: Admin and Super Admin panels load real request rows through existing RLS, create 5-minute signed links for private verification documents, and call a SECURITY INVOKER RPC to update the request and employer status atomically. No admin role was assigned; the database currently has zero admin_roles rows, so activation requires an explicitly authorized admin identity.

- Broadcast notifications: Super Admin-only server RPC broadcasts to confirmed, non-deleted Auth users, validates title/body and HTTPS destination, and inserts user-scoped notification rows. Super Admin notification panel displays the latest 50 rows (30 rendered). WhatsApp/email/push delivery remains a separate integration.


## Production-readiness review — 2026-12-19 (latest)
- The exact demo HTML is now connected to the Supabase adapter through `assets/js/tc-demo-frontend-bridge.js`; the earlier checkpoint above saying the UI was not yet wired is historical and superseded.
- Employer verification upload is now available after email confirmation from the employer dashboard. It reuses an active verification request and uploads to the private `company-verification` bucket; accepted formats are PDF/JPG/PNG/WEBP, maximum 10 MB.
- Latest GitHub Actions run `50506653849` passed: backend/bridge syntax, approved inline HTML JavaScript syntax, backend adapter contracts, frontend bridge contracts, and automatic job-alert migration contracts.
- PR #148 remains an open draft on `demo-rebuild-release`; it has not been merged. The live `main` site has not been replaced by this build.
- CSS parity check remains exact for all four CSS blocks (22,627 characters), but rendered pixel-level comparison has not been completed because no connected browser session is available.
- Authenticated end-to-end tests (signup confirmation, sign-in, profile update, apply/save, employer verification upload and admin review) have not yet been run. Do not mark these as passed based only on static contract tests.
- The original foundation schema still needs a canonical baseline migration so a clean Supabase project can be reconstructed from repository migrations. Existing live data and policies must be preserved while preparing that baseline.
- Supabase Auth leaked-password protection remains disabled and must be enabled in the project Auth security settings before production release.
- No admin role is configured. Do not assign one until the owner explicitly confirms the authorized account identity.
- Release gate: keep PR #148 in draft until browser visual parity, real authenticated flows, reproducible schema baseline, and remaining security settings are checked. Preserve `CNAME`, existing Auth users, storage buckets/objects, and all existing live-site content/data.


## Final security gate update — 2026-12-19
- Latest PR #148 head `9d33c78a0b4bf045146ec51b008b02f2563a1c17` passed GitHub Actions run `50508431869`; all syntax and contract-test steps completed successfully.
- A fresh all-schema Supabase table audit found `private.translation_review_audit` with RLS disabled. `anon` and `authenticated` currently have no direct SELECT or INSERT table privileges; the `private` schema itself grants USAGE to both roles. No policies exist on the audit table.
- The table is written by `private.record_tamil_translation_audit()` only through a SECURITY DEFINER trigger function owned by `postgres` (`rolbypassrls=true`), with an empty search_path. The linter still flags the table because RLS is disabled. Do not enable RLS automatically: if enabled without policies, direct role access will be blocked; the trigger writer should continue to bypass RLS as owner. Owner must decide whether to add RLS now, and what policy model (if any) is required.
- The other current security warnings remain: leaked-password protection disabled in Supabase Auth, and the authenticated-executable Super Admin broadcast SECURITY DEFINER RPC (which performs its own `auth.uid()` and `super_admin` role check). Do not weaken the RPC guard.
- Release remains blocked: PR is still Draft; no browser visual parity or authenticated end-to-end tests; canonical baseline migration is still missing; no admin role configured. No live deployment has occurred.


## RLS remediation applied — 2026-12-19
- Owner approved and applied `ALTER TABLE private.translation_review_audit ENABLE ROW LEVEL SECURITY` to project `qkmljuuusfjowexvybvy`.
- Verified `relrowsecurity=true`, `relforcerowsecurity=false`, zero policies, and no direct SELECT privilege for either `anon` or `authenticated`. This keeps the audit table inaccessible through ordinary client roles; no policy was added.
- A follow-up catalog check found no non-internal trigger currently attached to `private.record_tamil_translation_audit()`; therefore do not claim audit writes were verified. The SECURITY DEFINER function exists, owned by `postgres` with BYPASSRLS, but its trigger attachment was not found.
- Remaining Supabase security warnings: leaked-password protection disabled; authenticated users can execute the guarded Super Admin broadcast SECURITY DEFINER RPC. These remain release follow-ups.


## Migration reproducibility audit — 2026-12-19
- Compared the live Supabase migration history with `supabase/migrations/` on `demo-rebuild-release`.
- Live database history contains a large pre-reset history (including community, translation, CMS and other unrelated feature migrations), plus `20261218165845_blank_public_schema_reset` and the subsequent demo schema/security changes. The release branch currently contains only 10 SQL migration files and does not contain the blank-reset/base schema migration.
- Several migration filenames/timestamps in the branch do not match the live migration ledger; some SQL was applied directly under different ledger names. In particular, the branch's alert-preferences migration `20261219150000_add_user_job_alert_preferences.sql` is not present under that version in the live migration ledger, although the table exists.
- Therefore this branch is not yet a reproducible clean-database installation. Do not run `db reset`, `db push`, or replay the branch migrations against production. A proper baseline requires an explicit schema-only export and reconciliation of the live migration ledger, preserving all existing users, buckets, objects, and protected legacy data.
- Latest branch head `eaedd72d75e122c2665b00df7581896088a91c74` passed Actions run `50509642791` (syntax and all three contract-test suites). PR #148 remains Draft and unmerged.


## Live schema and remaining security review — 2026-12-19
- Read-only inventory of the current `public` schema found 12 tables: `admin_roles`, `audit_logs`, `employer_verification_requests`, `employers`, `job_applications`, `jobs`, `notifications`, `profiles`, `saved_jobs`, `site_settings`, `tc_job_alert_deliveries`, and `tc_job_alert_preferences`. All 12 currently have RLS enabled.
- The `private` schema currently contains three RLS-enabled tables: `edge_function_rate_limits`, `tamilan_ai_job_context_rate_limits`, and `translation_review_audit`.
- Captured the live public RLS policy inventory and ten public triggers in a read-only audit. The current public policy set is materially security-sensitive; a baseline must preserve exact predicates, trigger functions, foreign keys, checks, indexes, grants, and function bodies, not merely table columns or generated TypeScript types.
- Reviewed the remaining `public.tc_send_broadcast_notification(text,text,text)` linter warning. Its function body sets an empty search_path, checks `auth.uid()` and requires a matching `admin_roles.role = 'super_admin'` row before validating inputs and inserting notifications. Routine privileges show EXECUTE for `authenticated` only; no EXECUTE grant for PUBLIC or anon. This warning is intentional for the guarded RPC; do not remove the guard or grant broader access.
- Leaked-password protection remains an Auth dashboard setting; the available project/database connector does not expose a supported action to change that Auth setting. It remains a manual release gate.
- A schema-only export/pg_dump capability is not exposed by the currently available Supabase connector actions. Do not fabricate a baseline from TypeScript types or partial catalog output. A canonical migration must be produced from a complete schema-only dump or equivalent complete DDL export, then tested on an isolated clean database before release.


## Follow-up verification — 2026-12-19 (21:57 IST)
- Rechecked PR #148: head is `264027949f9eb74804143efc8fa511697cac93a6`, base `main` at `ead7178534bcaec535351e1a7aec89f429759474`; PR remains open, Draft, unmerged, and GitHub reports mergeable/clean.
- GitHub Actions run `50510684470` for the exact current head completed successfully. The single `syntax-and-contracts` job passed both JavaScript syntax checks, approved HTML inline-script syntax, backend and frontend bridge contract suites, and automatic job-alert migration contract tests.
- Rechecked live table metadata: all 12 public tables and all three private tables have RLS enabled. The job-alert delivery ledger is physically in the `public` schema (not `private`), but RLS is enabled, it has no client policies, and all table privileges are revoked from PUBLIC/anon/authenticated; its trigger function is not directly executable by those client roles. Do not describe it as a private-schema table.
- Confirmed the job-alert trigger is attached to `public.jobs` and invokes `public.tc_notify_matching_job_alerts()`; it inserts a delivery ledger row and then a user-scoped notification. The current public RLS policy inventory has owner-only CRUD policies for alert preferences; no client policy exists for the delivery ledger.
- The remaining security findings are unchanged: leaked-password protection is disabled in Supabase Auth (manual dashboard setting), and the Super Admin broadcast RPC remains callable by authenticated users but enforces the `super_admin` role inside its SECURITY DEFINER body.
- Browser-rendered visual parity and authenticated end-to-end flows are still not verified. Keep PR #148 Draft and do not merge/deploy to the live site until those release gates and a complete reproducible schema baseline are satisfied.


## Constraint and index inventory — 2026-12-19 (continued)
- Read-only catalog inspection captured primary keys, foreign keys, uniqueness rules, and CHECK constraints for the core account/job/application/alert tables. Important integrity rules include unique `(job_id, applicant_id)` applications, unique employer owner, unique job slug, constrained job category/status/government level, constrained application and employer-verification statuses, and an allow-list for alert channels (`wa`, `mail`, `push`).
- The alert delivery ledger has a composite primary key `(user_id, job_id)` plus cascading references to `auth.users` and `public.jobs`; this is the database-level deduplication guarantee for one in-app alert delivery per user/job.
- Captured current indexes across public/private tables, including published-job listing indexes, application lookup indexes, employer-verification review indexes, notification owner/time index, and primary-key indexes. These definitions must be preserved in any future canonical schema baseline.
- This is a partial catalog inventory, not a full schema dump: it does not capture every column default, generated expression, function body, extension, storage policy, Auth setting, or object outside the queried schemas. It must not be used as a replacement for the missing complete schema-only export.


## Column, sequence, and trigger-function inventory — 2026-12-19
- Read-only `information_schema.columns` inventory confirms 164 columns across the 15 current public/private tables: 142 public columns and 22 private columns. Per-table counts: public `admin_roles` 4, `audit_logs` 7, `employer_verification_requests` 9, `employers` 23, `job_applications` 8, `jobs` 47, `notifications` 7, `profiles` 21, `saved_jobs` 3, `site_settings` 4, `tc_job_alert_deliveries` 3, `tc_job_alert_preferences` 6; private `edge_function_rate_limits` 5, `tamilan_ai_job_context_rate_limits` 6, `translation_review_audit` 11.
- Captured nullability and default metadata through `information_schema.columns`. Two bigint sequences are visible in these schemas: `public.audit_logs_id_seq` and `private.translation_review_audit_id_seq`. Both are ascending, increment by one, and do not cycle.
- Rechecked all ten non-internal triggers in public/private schemas with their exact attached function schema/name. The jobs alert trigger is attached to `public.tc_notify_matching_job_alerts()`. A similarly named `private.tc_notify_matching_job_alerts()` function also exists as a separate legacy object; do not confuse it with the public trigger target or delete either without a full dependency review.
- The private schema still contains numerous SECURITY DEFINER routines from earlier feature generations, including community, chat, interview, translation and rate-limit functions. A new clean-install baseline must account for function bodies, owners, grants, dependencies and extensions, not only current public tables.
- GitHub Actions run `50511402339` completed successfully for commit `23c2f4667801e15cf9d75e1beb62feba4983d5cd`; the syntax-and-contracts check passed. PR #148 remains Draft and unmerged.
- This inventory is read-only and partial. It is not a complete schema export and must not be replayed as a migration.


## Function ACL, policy, schema and extension audit — 2026-12-19
- Read-only policy query returns 24 public RLS policies across 11 public tables; no policies are present in the private schema. All 15 inventoried public/private tables have RLS enabled; none currently has FORCE ROW LEVEL SECURITY.
- The `private` schema has USAGE granted to `anon`, `authenticated`, and `service_role`. The three private tables have no anon/authenticated table grants in the inspected ACL output; service_role has explicit access to `private.edge_function_rate_limits`. Keep schema USAGE and object-level grants distinct in any baseline.
- Important future-object risk: the current default privileges for objects created by postgres in `public` grant broad table privileges (ALL) and sequence privileges (USAGE/SELECT) to both `anon` and `authenticated`. This affects future objects created by that owner; it does not mean every existing table currently has those grants. Existing object ACLs were inspected separately. Do not silently carry this default into a clean baseline; explicitly review/revoke it in a controlled migration after confirming intended Data API access.
- Function ACLs were inspected with grantee IDs resolved to database roles. Most routines are postgres-owned; selected private routines are executable by authenticated and/or service_role, so their SECURITY DEFINER bodies and authorization checks require a full routine-by-routine review. Public SECURITY DEFINER routines currently include `tc_can_manage_job`, `tc_handle_new_user`, `tc_is_admin`, `tc_notify_matching_job_alerts`, and `tc_send_broadcast_notification`. Their definitions were captured for review; they use an empty search_path and schema-qualified object references. The broadcast routine performs an explicit auth.uid()/super_admin check before inserting notifications. Do not broaden its EXECUTE grants.
- Extension inventory: pg_cron 1.6.4, pg_net 0.20.4, pg_stat_statements 1.11, pgcrypto 1.3, plpgsql 1.0, supabase_vault 0.3.2, uuid-ossp 1.1. Extensions are installed in pg_catalog, extensions, or vault as shown by the catalog; extension ownership/configuration is part of a reproducible baseline.
- No ordinary views were returned from pg_views for public/private. This does not exclude other object kinds (materialized views, foreign tables, domains, composite types, event triggers, publications, scheduled jobs, storage/auth-managed objects).
- These results identify a default-privilege hardening item and additional dependency inventory still required. No production grants, policies, functions, tables, or data were changed in this audit.


## Supabase Security Advisor and supported schema-export route — 2026-12-19
- Supabase Security Advisor returned three categories:
  1. INFO `rls_enabled_no_policy` (4 findings): the three private rate-limit/translation audit tables and `public.tc_job_alert_deliveries` have RLS enabled with no policies. These tables are deliberately not exposed for direct client CRUD; do not add permissive policies just to silence the informational finding.
  2. WARN `authenticated_security_definer_function_executable` (1 finding): `public.tc_send_broadcast_notification(...)` is executable by authenticated users. This is currently intentional for the Super Admin UI, and the function body explicitly checks non-null `auth.uid()` and `admin_roles.role='super_admin'` before inserting. Keep the internal check and do not grant anon/PUBLIC access; alternatively a future RPC proxy design can be evaluated, but no change is made here.
  3. WARN `auth_leaked_password_protection`: Supabase Auth leaked-password protection is disabled. This is an Auth dashboard setting and remains a manual hardening task; no password/auth setting was changed.
- Supabase's current CLI documentation confirms the supported route for a reproducible schema export is `supabase db dump --db-url ...` (uses pg_dump with Supabase-managed schema filtering). The default schema dump excludes data and custom roles; role/data exports are separate options. Supabase documentation also warns that target-project default privileges can silently re-grant broad anon/authenticated access on restore, so the recorded public default-ACL finding must be addressed before a clean restore.
- This connector does not expose a direct schema-dump/download function. A controlled GitHub Actions workflow using the existing protected DB URL secret and Supabase CLI/Docker is a viable next path, but it must be validated against the actual secret/connection mode first. Do not print the connection string or place it in logs/artifacts. The earlier pg_dump host-resolution failure means a workflow must test DNS/connectivity without echoing credentials before exporting.
- No production schema, policies, grants, functions, Auth settings, or user data were modified in this round.


## Exact migration-ledger reconciliation — 2026-12-19 (continued)
- Read the live Supabase migration ledger and the release branch `supabase/migrations/` directory side by side. The live ledger contains the reset baseline marker `20261218165845_blank_public_schema_reset`, followed by the six reset-era migrations through `20261219114703_restore_employer_verification_storage_access`, then three later applied migrations recorded under different version/name pairs: `20261219134828_add_atomic_employer_verification_review`, `20261219135514_add_super_admin_broadcast_notifications`, and `20261219144112_add_automatic_government_job_alert_notifications`.
- The release branch currently contains ten SQL files. Its last four filenames/versions are `20261219150000_add_user_job_alert_preferences.sql`, `20261219190000_add_atomic_employer_verification_review.sql`, `20261219200000_add_super_admin_broadcast_notifications.sql`, and `20261219210000_add_automatic_government_job_alert_notifications.sql`. These do not form a one-to-one version/name match with the live migration ledger; the live ledger also has no recorded migration for the job-alert-preferences file's version, although the corresponding table exists in the live schema.
- This confirms that the release branch's migration directory is not currently a replayable representation of the live database history. Do not run `supabase db push`, `db reset`, or blindly mark migrations as applied. First obtain a complete schema-only export using the protected connection, reconcile each SQL file with the live DDL and migration history, then test a reproducible install on an isolated empty database. Only after that should a canonical baseline and clean ordered migration chain be committed.
- The current PR head `92fb33cb0b706c550895dbdb510ef57288b76490` has a completed successful GitHub Actions run (`50511651586`) for the backend/frontend syntax and contract suite. That CI result does not validate database migration replay, browser-rendered visual parity, or authenticated end-to-end flows.
- This reconciliation was read-only. No production schema, migration ledger, grants, policies, Auth settings, storage objects, or user records were changed.


## Latest Supabase advisor and health recheck — 2026-12-19
- Re-ran Supabase Security, Health, and Performance checks. Health completed with no findings; Performance completed with no warning-level findings.
- Security results remain the same three categories: leaked-password protection disabled (one warning); authenticated execution of `public.tc_send_broadcast_notification(...)` (one warning, with the function's internal Super Admin authorization guard retained); and four informational RLS-enabled/no-policy tables (`private.edge_function_rate_limits`, `private.tamilan_ai_job_context_rate_limits`, `private.translation_review_audit`, and `public.tc_job_alert_deliveries`). No permissive policies were added and no function grants were broadened.
- Rechecked Supabase CLI v3 breaking-change guidance: v3 database commands target local by default and use `--remote=<ref|branch|url>`; legacy `--db-url` is deprecated and removed in v4. Any new backup workflow must pin a known CLI major and use that major's documented remote flag, rather than relying on implicit defaults.
- The existing encrypted backup workflow is present on the pre-reset backup branch, not in the current release branch. It expects both `SUPABASE_DB_URL` and `BACKUP_ENCRYPTION_KEY` repository secrets, validates URL parsing, then dumps roles, schema, and data and encrypts the archive before artifact upload. The earlier DNS/host-resolution failure is still unresolved; no backup was run in this audit pass, and no secret value was read or emitted.
- The current branch therefore still lacks a confirmed, retrievable, encrypted schema export. Do not create a pretend baseline from the partial catalog inventory or mark migrations as applied. A complete export plus isolated restore test remains a release blocker.
- This pass was read-only. No production tables, rows, RLS policies, function grants, Auth settings, or storage objects were changed.


## Current release branch status refresh — 2026-12-19
- Current PR #148 head is `6002673e616e80bba791039628db02aaa3f0237c`; GitHub currently reports it open, Draft, unmerged, and mergeable. The PR remains intentionally Draft because database migration replay, visual parity, and authenticated browser flows are not yet verified.
- The latest functional CI run available for the code-bearing commit `92fb33cb0b706c550895dbdb510ef57288b76490` is run `50511651586`, completed successfully. The job's individual checks all passed: adapter syntax, frontend bridge syntax, inline HTML JavaScript syntax, backend adapter contract tests, frontend bridge contract tests, and automatic job-alert migration contract tests.
- The latest head commit only changes this audit document; the workflow path filters do not include `docs/**`, so GitHub correctly did not start a new CI run for that documentation-only commit.
- Re-read the live migration ledger: it still records the three post-reset applied migrations under versions `20261219134828`, `20261219135514`, and `20261219144112`, while the release branch SQL files use different versions/names for those migrations and include an unrecorded job-alert-preferences migration file. The replay mismatch remains unresolved.
- No production changes were made. Do not mark PR ready, merge, or deploy until the backup/export, isolated restore, visual comparison, and authenticated flow gates are complete.


## Backup workflow failure root-cause check — 2026-12-19
- Retrieved the two historical `Secure Supabase Database Backup` workflow job logs (run IDs `45864387343` and `45864239065`) from the pre-reset backup branch.
- Both runs stopped in the initial required-secret validation step, before URL parsing, DNS lookup, database connection, or any pg_dump command. The explicit log message is `Missing SUPABASE_DB_URL repository secret`; the environment showed the secret was empty. Therefore the earlier assumption that these two runs failed because of DNS/host resolution was incorrect and is superseded by this log evidence.
- The logs do not reveal whether `BACKUP_ENCRYPTION_KEY` is configured because validation exits immediately on the missing database URL. No secret values were printed or accessed.
- Correct blocker: the repository Actions secret `SUPABASE_DB_URL` is absent or unavailable to those workflow runs. The backup cannot begin until a valid database connection string is configured as a GitHub Actions secret; then the workflow must be rerun and its URL parsing, network connectivity, dump, encryption, and restore verification stages inspected.
- No workflow was dispatched in this pass, no secrets were changed, and no production database or user data was touched.


## Release gate refresh after backup-log investigation — 2026-12-19
- GitHub Actions run `50512518681` for the current release PR head completed successfully. All six functional checks passed: Supabase adapter syntax, frontend bridge syntax, inline HTML JavaScript syntax, backend adapter contract tests, frontend bridge contract tests, and automatic government-job-alert migration contract tests.
- GitHub currently reports PR #148 as open, Draft, unmerged, and `mergeable=true`. The earlier `mergeable=false` response was transient; no merge conflict is currently reported.
- Correction to the older backup note above: the two historical backup runs inspected in run IDs `45864387343` and `45864239065` did not reach DNS or database connectivity. They both failed before that at required-secret validation because `SUPABASE_DB_URL` was empty/unavailable. The historical DNS-failure statement is not evidence for those two runs.
- Remaining release blockers are unchanged: a protected DB URL and encryption secret must be configured before a real encrypted backup/export can run; migration ledger and branch migration files must be reconciled and replay-tested on an isolated database; visual comparison and authenticated browser flows remain unverified. No live deployment is authorized by these checks.


## Continued live audit checkpoint — 2026-12-19
- Re-read PR #148 metadata: it remains open, Draft, and unmerged. At the time of the first check it was reported mergeable; after this audit-only documentation commit, GitHub's latest response reports `mergeable=false`, so the mergeability state needs a fresh check before any release decision. The 18-file release branch remains separate from live `main`.
- Re-read the live migration ledger. It still ends with post-reset entries `20261219134828_add_atomic_employer_verification_review`, `20261219135514_add_super_admin_broadcast_notifications`, and `20261219144112_add_automatic_government_job_alert_notifications`. The branch still has different versions/names for these SQL files and an unrecorded `20261219150000_add_user_job_alert_preferences.sql`. No migration replay was attempted.
- Re-queried PostgreSQL default ACLs with role IDs resolved safely through `aclexplode`: objects created by owner `postgres` in `public` inherit ALL four table privileges (SELECT/INSERT/UPDATE/DELETE) and sequence SELECT/USAGE for both `anon` and `authenticated`. This is a future-object default only; it does not override the separate per-table ACL audit. No ACL changes were made.
- Rechecked the three release-critical RPCs: `review_employer_verification_request(uuid,text,text)` is SECURITY INVOKER with empty search_path and EXECUTE for authenticated; `tc_notify_matching_job_alerts()` is SECURITY DEFINER with empty search_path and postgres-only EXECUTE; `tc_send_broadcast_notification(text,text,text)` is SECURITY DEFINER with empty search_path and EXECUTE for authenticated plus postgres. The broadcast routine's internal Super Admin guard remains required; no grants were changed.
- The live database and repository migration histories remain non-reproducible as a clean install until a complete protected schema export and isolated restore test are completed. Do not run `db push`, `db reset`, or replay these files against production.
- This checkpoint is read-only evidence documentation. It does not resolve the migration mismatch, create a backup, verify browser-rendered parity, or complete authenticated end-to-end tests. PR #148 remains Draft and no live deployment was performed.


## Migration reconciliation follow-up — 2026-12-19
- Fresh GitHub metadata now reports PR #148 as open, Draft, unmerged, and `mergeable=true`. The prior `mergeable=false` response was transient; this is not a merge approval.
- A fresh live catalog inspection confirms that the schema objects expected by the first six release migrations are present: the demo profile/employer/job columns, the application-status guard trigger, employer-verification request policies and updated-at trigger, and the scoped employer/job policies. This confirms object presence, not byte-for-byte equivalence of every function, policy expression, index, grant, or dependency.
- The live ledger contains exact version/name matches for the first six release migration files (versions `20261219114327` through `20261219114703`).
- The three later release files do not have matching ledger identifiers: the live ledger records employer-review, broadcast-notification, and automatic-job-alert migrations under versions `20261219134828`, `20261219135514`, and `20261219144112`, while release filenames use `20261219190000`, `20261219200000`, and `20261219210000`. The job-alert-preferences table/policies exist live, but its `20261219150000` release migration is not recorded in the live migration ledger.
- Catalog inspection confirms live columns, policies and triggers for these features, including the job-alert preferences owner policies and the automatic job-alert trigger. Do not replay these DDL files against production: their effects are already present and duplicate execution risks unintended changes.
- The safe next migration task is to build a canonical baseline from a protected schema-only export, preserve the existing live migration ledger as historical evidence, and validate a clean restore in an isolated Supabase project. A hand-written “mark applied” entry is not a substitute for schema equivalence or restore testing.
- No production SQL was changed, no secrets were accessed, no backup was created, and no deployment/merge was performed in this follow-up.


## Latest release-gate checkpoint — 2026-12-19
- Current PR #148 state was re-read from GitHub: open, Draft, unmerged, and mergeable=true; head commit 2943d96d8db7b03df61e250c8074d647cf8a1a77. Mergeability is only GitHub's conflict calculation and does not satisfy the documented visual/authenticated release gates.
- CI for that exact head completed successfully: run 50514351450, job syntax-and-contracts. The workflow checks adapter/bridge/inline-script syntax and the backend, frontend bridge, and automatic job-alert migration contract suites. This is not a browser-rendered or authenticated end-to-end test.
- Captured a fresh read-only live catalog manifest: all 12 public tables have RLS enabled (none currently FORCE RLS); 26 indexes; 23 public RLS policies; and 10 non-internal public triggers. Policy expressions, index definitions and trigger definitions were included in the manifest review. No schema or ACL changes were applied.
- The live manifest includes the employer verification request update guard, job application status guard, job alert trigger, owner-scoped job-alert preference policies, and the existing public job read policy. This adds stronger evidence for object presence but is still not a complete schema export: it does not capture every column/default/constraint, function body, type, extension, storage/Auth configuration, role grant, or data dependency.
- A correction to the preceding audit note: the earlier mergeable=false was temporary; the latest current GitHub result is mergeable=true. A stale checkpoint line above that says the latest result was false should be read as superseded by this checkpoint.
- Still blocked: complete protected schema/data backup and isolated restore test because the required GitHub Actions secrets have not been validated; full canonical migration baseline; browser visual comparison and authenticated registration/login/job application flow tests. No production SQL, merge, or live deployment was performed.


## Backup evidence correction — 2026-12-19
- Verified historical Secure Supabase Database Backup run #9 (run ID 46924250094, 2026-12-02) directly from GitHub Actions: overall conclusion success. Its job steps confirm both required secrets passed validation, the database URL format check passed, roles/schema/data dumps completed, encryption/decryption verification completed, and the encrypted artifact upload step succeeded.
- This proves the two required secrets were present and valid at the time of that run; it does not prove their current values or current configuration state, which cannot be read through the connected GitHub integration.
- The workflow retention is 7 days. The artifact list for run #9 is now empty, so that historical backup is no longer available for a restore rehearsal. A fresh post-reset backup run is required.
- The separate restore-verification workflow on work/backup-restore-verification defaults to old run ID 46924250094 and verifies legacy table names (government_jobs, government_notice_reviews, external_job_candidates), which do not match the current clean schema's jobs/profiles/employers/application tables. Do not run that restore workflow unchanged against the current release database; update its expected object checks and supply a fresh backup run ID first.
- Latest release PR check #120 (run ID 50514445241) completed successfully across syntax, backend adapter, frontend bridge, and automatic job-alert contract tests. This is CI evidence only, not browser visual or authenticated end-to-end validation.
- No production database changes, merge, or deployment were made during this checkpoint.
