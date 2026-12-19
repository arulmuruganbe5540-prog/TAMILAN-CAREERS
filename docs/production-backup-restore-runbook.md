# Production Backup and Restore Runbook

This runbook is deliberately conservative. Do not apply production migrations or deploy database-dependent Edge Functions until a fresh backup has been created, verified, and its recovery path reviewed.

## Current backup workflow

The repository workflow `.github/workflows/supabase-backup.yml` creates an encrypted database dump artifact. It requires the GitHub Actions repository secrets:

- `SUPABASE_DB_URL`
- `BACKUP_ENCRYPTION_KEY` (at least 32 characters)

Never paste either value into an issue, pull request, source file, or chat. Configure them only in the repository's Actions secrets settings.

The workflow currently retains its encrypted artifact for 7 days. Download and store a verified copy in an approved secure location before that retention period expires.

## Important coverage limits

Supabase-managed `auth` and `storage` schemas are not included in the standard database dump used by this workflow. Therefore the encrypted SQL archive is not, by itself, a complete project recovery package.

Before release, separately record and protect:

- Auth user recovery/export plan (never export passwords or expose tokens).
- Storage bucket names, public/private settings, MIME restrictions, and size limits.
- Storage object inventory and binary exports. The latest audit found 10 buckets and 0 objects; re-check bucket settings and object inventory immediately before a release.
- Required project configuration, Auth URL/redirect settings, Edge Function secrets, and scheduled jobs. Record names and configuration only; never record secret values.

## Run and verify a backup

GitHub only accepts the `workflow_dispatch` event for a workflow file that exists on the repository's default branch. These workflow files are currently proposed in a draft pull request, so they cannot be dispatched until that pull request has been reviewed and merged into `main`. Do not merge solely to make a backup workflow runnable; complete the normal review and release approval first.

After the workflow is present on the default branch:

1. In GitHub, open Actions and select **Secure Supabase Database Backup**.
2. Confirm both required repository secrets are configured. Do not reveal their values.
3. Select the intended source branch (normally `main`) and run the workflow manually against the intended production project.
4. Confirm every workflow step succeeds and the encrypted artifact is uploaded.
5. Download the artifact; verify its SHA-256 file with `sha256sum -c tamilan-careers-db-backup.sha256`.
6. Confirm the archive can be decrypted using the separately held encryption key, and that it contains the roles, schema, and data SQL files.
7. Store the verified encrypted artifact and key separately in secure locations.

A workflow run that merely starts is not a verified backup. A successful artifact upload and checksum/decryption inspection are required.

## Restore rehearsal

- Do not restore over Production as a test.
- Use only a genuinely free isolated environment. Do not create a billable Supabase Preview Branch without explicit cost approval.
- Match the isolated PostgreSQL restore image to the production engine version. The current Production project reports PostgreSQL `17.11.0.019`; the restore workflow is pinned to that exact image tag. Re-check the project version before each rehearsal and update the image tag deliberately if Production is upgraded.
- Restore roles, schema, and data in the documented order using the supported Supabase/Postgres restore procedure.
- Before applying the schema dump to a new Supabase-compatible target, revoke target-side default privileges owned by `postgres` for `anon` and `authenticated` on tables, functions, and sequences. The current production catalog shows these grants are attached to `postgres` in `public`; revoke that role's defaults explicitly, then let the source schema dump re-apply the source project's reviewed default ACLs. This prevents unrelated target defaults from silently widening access.
- Recreate and verify bucket configuration separately; restore object binaries separately if any exist.
- Verify application-critical tables, RLS policies, functions, Auth recovery approach, and Storage access behavior.
- Record the rehearsal date, source backup checksum, environment, errors, and outcome without including secrets.

## Release gate

Production migrations and Edge Function deployments remain blocked until:

- A fresh encrypted database backup is verified.
- Auth and Storage recovery gaps have a documented, tested approach.
- A restore rehearsal has succeeded in a non-production environment.
- The release migration list and Edge Function changes have been reviewed.

If any item is incomplete, stop the release.

## Current application-schema restore checks

The isolated restore-verification workflow checks that the current application tables exist after restore and that row-level security is enabled on each: `profiles`, `employers`, `jobs`, `job_applications`, `saved_jobs`, `notifications`, `admin_roles`, `site_settings`, `employer_verification_requests`, `tc_job_alert_preferences`, and `tc_job_alert_deliveries`.

The restore workflow requires an explicit, fresh GitHub Actions backup run ID. Do not use the historical run `46924250094`: its 7-day artifact retention has expired, and it predates the clean reset. First run the backup workflow on the intended post-reset source branch, confirm successful encrypted artifact upload, then pass that new run ID to the restore rehearsal. Auth and Storage data remain excluded from this SQL rehearsal and require separate recovery planning.
