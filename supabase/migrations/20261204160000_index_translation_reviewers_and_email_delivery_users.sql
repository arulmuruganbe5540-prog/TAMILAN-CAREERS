-- Add covering indexes for the three foreign keys reported by Supabase Advisor.
-- These indexes preserve all rows and policies; they only improve FK checks and user-scoped lookups.
create index if not exists government_job_translations_reviewed_by_idx
  on public.government_job_translations (reviewed_by)
  where reviewed_by is not null;

create index if not exists private_job_translations_reviewed_by_idx
  on public.private_job_translations (reviewed_by)
  where reviewed_by is not null;

create index if not exists tc_notification_email_deliveries_user_id_idx
  on public.tc_notification_email_deliveries (user_id);
