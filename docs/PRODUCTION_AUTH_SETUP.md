> **Current release status — 20 Dec 2026:** The current public frontend is Phase 1 (UI only). The account, sign-in, OTP, Google OAuth, profile, saved-job, application, employer, Admin publishing, and automated posting controls in index.html are intentionally disabled until the Supabase integration phase is completed and tested. The instructions below are preparation notes for that next phase; they do not mean those flows are currently active. Do not re-enable browser-only authentication or local Super Admin provisioning. The current frontend uses browser storage only for theme preference and temporary page navigation state. No production Auth settings, schema, roles, or rows were changed by the frontend phase.

# Production authentication setup

This guide is required before publishing the new Tamilan Careers frontend. Do not commit OAuth client secrets, Supabase secret keys, passwords, or email credentials to this repository.

## 1. Supabase project

Open the TamilanCareers project in the Supabase Dashboard.

### Email OTP

1. Open **Authentication → Email Templates → Magic Link** and include the six-digit token variable `{{ .Token }}` in the message body (for example, `Your Tamilan Careers sign-in code is {{ .Token }}`).
2. Open **Authentication → Email Templates → Confirm signup** and also include `{{ .Token }}` there. New or unconfirmed addresses can receive the signup-confirmation template rather than the Magic Link template; updating only Magic Link is not sufficient for a reliable six-digit-code experience.
3. Save both templates and keep email confirmations enabled.
4. Confirm the email provider is configured and can deliver messages to addresses outside the project team.
5. Keep the frontend's OTP flow aligned with Supabase email OTP: it calls `signInWithOtp({ shouldCreateUser: false })` and verifies with `verifyOtp({ type: 'email' })`.

The six-digit OTP UI will not work as intended if either applicable template sends only a clickable magic link without displaying the token. Supabase documents a default 60-second wait between OTP requests for the same user and a default one-hour OTP expiry; the dashboard settings can change these values.

### Site URL and redirect allow-list

In **Authentication → URL Configuration**:

- Set the Site URL to `https://tamilancareers.in`.
- Add `https://tamilancareers.in` to the Redirect URLs allow-list.
- If the site is also tested on a separate preview hostname, add that exact hostname explicitly; remove it when no longer needed.

The current Google OAuth client requests `redirectTo: location.origin`, so the exact production origin must be allowed.

### Email delivery and server-side rate limits

The Supabase built-in email service is for evaluation, not production delivery: it is limited to 2 emails per hour for the whole project and only sends to addresses belonging to the Supabase organisation team. This is not fixed by upgrading the Supabase plan. For public registration and OTP delivery to ordinary users, configure a custom SMTP provider or a Send Email Auth Hook; Supabase documents that these can be used on the Free plan, although the external email provider may have its own pricing and sending limits. Configure it under the project's Authentication email/SMTP settings, then verify delivery to an address that is not on the Supabase team.

Review **Authentication → Rate Limits** before release. The frontend's 60-second resend countdown is only a user-interface guard; Supabase Auth must remain the authoritative server-side limiter. Keep email confirmation enabled, and consider CAPTCHA protection before opening public signup to reduce automated abuse. Official references: https://supabase.com/docs/guides/auth/auth-smtp and https://supabase.com/docs/guides/auth/rate-limits.

## 2. Google OAuth

In Google Cloud Console, open the OAuth 2.0 Web client used for Tamilan Careers.

- Authorized JavaScript origin: `https://tamilancareers.in`.
- Authorized redirect URI: `https://qkmljuuusfjowexvybvy.supabase.co/auth/v1/callback`.

Copy the OAuth Client ID and Client Secret into **Supabase → Authentication → Providers → Google**. Save them in the Supabase Dashboard only. Never add the Client Secret to GitHub, frontend HTML, or public environment variables.

Verify that the Google consent screen and OAuth client are enabled for the intended users.

## 3. First administrator provisioning

The production `public.admin_roles` table was checked during release preparation and currently contains **zero rows**. Therefore, no account can currently pass the website's admin-role check or open the admin job-draft tools.

Before admin testing, the project owner must:

1. Sign in to the intended owner account and confirm its exact UUID in Supabase Authentication → Users.
2. In the Supabase SQL Editor, have the project owner (or another trusted database administrator) grant `super_admin` to that exact UUID in `public.admin_roles`.
3. Re-query `public.admin_roles` and confirm that the expected UUID has the `super_admin` role.
4. Sign in to the website with that account and verify the admin entry appears.

Example SQL for the trusted Supabase SQL Editor (replace the UUID with the exact, verified Auth user UUID; this statement only inserts a role for an existing email-confirmed account):

```sql
insert into public.admin_roles (user_id, role, granted_by)
select id, 'super_admin', id
from auth.users
where id = 'REPLACE_WITH_VERIFIED_AUTH_USER_UUID'::uuid
  and email_confirmed_at is not null;
```

After running it, the SQL Editor should report one inserted row. If it reports zero, stop and verify the account UUID and email-confirmation state. If it reports a uniqueness conflict, inspect the existing role row instead of deleting or overwriting it. Never run this statement from frontend JavaScript or a public API.

Do not guess a UUID, grant a role based only on an email string, or expose a service-role key in the browser/repository. Do not grant the first administrator through a public signup flow. This is an owner-controlled database operation; it has **not** been performed by this website change.

### Production role-policy inspection (20 December 2026)

A read-only inspection of the production database confirmed the following:

- Row Level Security is enabled on `public.admin_roles`, `public.jobs`, and `public.profiles`.
- `admin_roles_self_read` is the only listed policy on `public.admin_roles`: authenticated users can read only their own role row. No client-side INSERT, UPDATE, or DELETE policy is present. This is intentional for owner-controlled role provisioning; do not add a public role-grant path.
- `public.tc_can_manage_job(text)` and `public.tc_is_admin()` are `SECURITY DEFINER` functions with an empty `search_path`. The job-management check reads `public.admin_roles` and grants category-specific access to `super_admin`, `admin`, `govt_editor`, or `job_editor` as appropriate.
- Production currently has no rows in `public.admin_roles`; the first administrator still needs the owner-controlled provisioning step above.
- The currently installed production `jobs_public_read` policy has the 10-day lower bound and application-deadline check, but does not yet have the future-publication upper bound. The separate follow-up migration below is therefore a required release step, not a completed production change.

These findings are a snapshot from a read-only inspection, not a substitute for rechecking the live policies immediately before release. No production database objects or rows were changed during this inspection.

## 4. Required browser tests before release

Run these tests on the actual production hostname after the configuration is saved:

1. Register a new test account; confirm the email arrives and the profile name is displayed after sign-in.
2. Sign out, request an email OTP for that existing account, and confirm the email contains a six-digit code.
3. Enter the code; verify sign-in succeeds and the account dialog closes.
4. Try an incorrect/expired code; verify a clear error is shown and no session is created.
5. Sign out, sign in with Google, and confirm the browser returns to `https://tamilancareers.in`.
6. Confirm the account name is stable after refresh and sign-out returns to the public homepage.
7. Sign in with the provisioned authorised admin account; confirm only the admin can access draft creation.
8. Confirm a normal account cannot access admin draft creation.
9. Save a test draft and verify its source URL, source type, verification timestamp and draft status in the database. Delete the test row only after confirming it is not real recruitment data.

Do not use a real user's account for test registrations. Remove test accounts only after verifying they are not production users.

## 5. Release gate

Do not merge or deploy until all of the following are true:

- Website Validation workflow passes on the final PR commit.
- Supabase email OTP template and Google provider are configured.
- The first administrator is provisioned and verified by the project owner.
- All browser tests above pass on the actual hostname.
- The database policy migration has been reviewed and applied deliberately.
- Mobile UI has been reviewed against the supplied demo.
- The production homepage, privacy page, robots.txt, and sitemap are checked after deployment.

When the Supabase client is connected in the next phase, the browser must use only the Supabase publishable key. Never place a Supabase service-role key in browser code.


### Public job date boundary migration

The follow-up migration `supabase/migrations/20261220090000_exclude_future_published_jobs.sql` adds the database-side upper bound `coalesce(published_at, created_at) <= now()`. This keeps anonymous/authenticated public reads aligned with the frontend and prevents future-dated notices from appearing early. It preserves the existing 10-day lower bound, application deadline, authorised job-manager access, and employer-owned row access.

This migration is committed to the review branch only. It has **not** been applied to production. The project owner must review the SQL and deliberately apply it through the approved migration process before release; then verify the resulting policy and run the production read-access checks. Do not edit the already-applied earlier migration to make this change.

### Production security-warning review (20 December 2026)

A read-only Supabase security review returned two warnings:

- **Leaked password protection is disabled.** This project is currently on Supabase Free. Supabase's official password-security documentation states that HaveIBeenPwned-based leaked-password protection is available on Pro Plan and above, so the toggle is not available to enable on the current Free plan. Do not keep searching for a missing toggle or claim this warning can be cleared without upgrading. Free-plan mitigation: in **Authentication → Sign In / Providers → Email**, set a minimum password length of at least 8 characters (prefer a stronger length such as 12 where compatible with the app) and require digits, lowercase, uppercase, and symbols; save and test registration/password changes. These controls improve password strength but do not check breached-password lists and do not clear the leaked-password warning. Revisit the leaked-password toggle only after a plan upgrade. Official reference: https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection. No Auth setting was changed during this review.
- **Authenticated execution of `public.tc_send_broadcast_notification(text,text,text)`.** The function is `SECURITY DEFINER`, owned by `postgres`, and explicitly sets an empty `search_path`. Its body rejects calls unless `auth.uid()` belongs to a `super_admin` row in `public.admin_roles`, validates title/body lengths and HTTPS target URLs, and inserts notifications only for confirmed, non-deleted users. The observed ACL allows `authenticated` execution, but not `anon` or `service_role`; the notifications table has RLS enabled and currently contains zero rows. No unauthorised path was demonstrated by this inspection.

The authenticated EXECUTE grant is still flagged by the linter because the database cannot infer the function's internal role guard. Do not remove the grant blindly: doing so may break any existing Super Admin broadcast workflow. Before changing it, locate and test all callers; if a future server-side-only design is adopted, move invocation behind a trusted server function and then revoke client EXECUTE. Recheck function definition, grants, and notifications RLS before release. No grants, function definitions, Auth settings, or production rows were changed during this review.


#### Broadcast function caller inventory

A follow-up read-only caller search on 20 December 2026 found no direct invocation of `tc_send_broadcast_notification` in the new website's `index.html` or any other file changed by PR #157. A database search of other function bodies, views, and materialized views also returned no references to this function. This narrows the known in-repository/database callers to none, but it does not prove that no external client, older deployed frontend, scheduled process, or operator workflow calls the RPC. Therefore, the authenticated EXECUTE grant remains unchanged pending owner confirmation that the legacy broadcast feature is retired and any external callers have been checked. If confirmed unused, remove the authenticated grant in a separately reviewed migration and verify the admin notification workflow is intentionally retired. No grant change was made during this inventory.
