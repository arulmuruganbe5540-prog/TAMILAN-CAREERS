# Demo rebuild integration audit

## Source of truth
- User-approved visual reference: `Tamilan Careers – டெமோ வெப்சைட்.html` (179,688 bytes).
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
4. [Started] Added `assets/js/tc-demo-backend.js` for Supabase Auth, profiles, employers, published jobs, applications, saved jobs and notifications. UI event handlers still need to be connected, and email-confirmation flows need end-to-end testing.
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
