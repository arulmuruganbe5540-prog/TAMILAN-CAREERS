# TAMILAN CAREERS backend inventory for Velai Vaasal integration

Inspection date: 16 December 2026  
Mode: read-only inspection; no database or production setting changed.

## Confirmed project

- Supabase project: `TamilanCareers`
- Project ref: `qkmljuuusfjowexvybvy`
- Region: `ap-south-1`
- Status: `ACTIVE_HEALTHY`
- Applied migration count: 144

## Existing database assets to reuse

All listed tables below have Row Level Security enabled at inspection time.

### Identity and seeker data
- `profiles`
- `user_roles`
- `user_settings`
- `job_seeker_profiles`
- `candidate_education`
- `candidate_experience`
- `candidate_skills`
- `candidate_languages`
- `candidate_preferences`
- `candidate_certifications`
- `candidate_saved_jobs`
- `candidate_resumes`
- `job_alerts`

### Jobs, employers and applications
- `companies`
- `company_members`
- `jobs`
- `government_jobs`
- `private_jobs`
- `international_jobs`
- `government_job_applications`
- `private_job_applications`
- `international_job_applications`
- `job_posting_drafts`
- `admin_job_post_reviews`
- `company_verification_requests`
- `company_verification_documents`

### Official source and review pipeline
- `government_notice_sources`
- `government_notice_source_scan_history`
- `government_notice_reviews`
- `government_notices`
- `external_job_sources`
- `external_job_candidates`
- `super_admin_source_directory`
- `super_admin_activity_logs`

### SEO, notifications and site settings
- `site_settings`
- `seo_job_profiles`
- `seo_keyword_metrics`
- `seo_engine_runs`
- `government_job_translations`
- `tc_notifications`
- `tc_email_notification_preferences`
- `tc_notification_email_deliveries`

## Existing relevant Edge Functions

The following functions were active during inspection:
- `scan-government-notice-sources`
- `extract-government-notice-details`
- `extract-government-notice-pdf`
- `extract-government-notice-html`
- `ingest-government-notices`
- `scan-external-job-sources`
- `analyze-external-job-candidates`
- `manage-hiring`
- `company-members`
- `company-resume-access`
- `send-notification-email`
- `google-indexing-notify`

Do not create duplicate scanners, job pipelines, company APIs or notification services until the existing functions have been reviewed and mapped to the demo UI.

## Current public frontend connection

The existing root `index.html` already initializes Supabase using the project's publishable key and reads published rows from `government_jobs`. Reuse the existing shared client/config pattern where practical; never add a service-role or secret key to browser code.

## Row-count snapshot (not a data-quality verdict)

- `government_jobs`: 2 rows
- `private_jobs`: 0 rows
- `international_jobs`: 0 rows
- `government_notice_reviews`: 607 rows
- `profiles`: 3 rows
- `user_roles`: 5 rows

Counts can change; they are an inspection snapshot only. No rows were modified.

## Security review findings to account for

The Supabase security checks reported:
- 1 warning for an anonymous-executable `SECURITY DEFINER` function: `get_public_blogger_settings()`.
- 46 warnings for authenticated-executable `SECURITY DEFINER` functions; each function needs an authorization review before the new UI relies on it.
- Leaked-password protection is disabled.

These are pre-existing project findings, not changes made by this integration. Do not attempt broad policy/function rewrites as part of the UI port. Review each function's intended callers, body-level authorization and RLS interaction before wiring it to a button.

## Next engineering actions

1. Inspect current auth flows and role/MFA guards in the repository.
2. Map demo login/register/profile actions to existing Supabase Auth and profile tables.
3. Map job listing/detail/search to the existing typed job tables and existing published-job policies.
4. Map employer submission and admin approval to the existing draft/review/verification functions.
5. Map source automation to the existing official-source scanner and review queue. Remove the demo's random/mock generation path from production execution.
6. Verify each flow against existing RLS and Edge Function authorization before enabling writes.
