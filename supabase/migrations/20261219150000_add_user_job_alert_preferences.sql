-- Per-user job alert preferences. Delivery channels are preferences only;
-- delivery is enabled separately when each provider integration is configured.
create table if not exists public.tc_job_alert_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state text not null default '',
  qualification text not null default '',
  channels text[] not null default '{}'::text[],
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tc_job_alert_state_length check (char_length(state) <= 80),
  constraint tc_job_alert_qualification_length check (char_length(qualification) <= 120),
  constraint tc_job_alert_channels_valid check (
    channels <@ array['wa','mail','push']::text[]
  )
);

alter table public.tc_job_alert_preferences enable row level security;
revoke all on public.tc_job_alert_preferences from anon;
revoke all on public.tc_job_alert_preferences from authenticated;
grant select, insert, update, delete on public.tc_job_alert_preferences to authenticated;

drop policy if exists tc_job_alert_preferences_owner_select on public.tc_job_alert_preferences;
create policy tc_job_alert_preferences_owner_select
  on public.tc_job_alert_preferences for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists tc_job_alert_preferences_owner_insert on public.tc_job_alert_preferences;
create policy tc_job_alert_preferences_owner_insert
  on public.tc_job_alert_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists tc_job_alert_preferences_owner_update on public.tc_job_alert_preferences;
create policy tc_job_alert_preferences_owner_update
  on public.tc_job_alert_preferences for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists tc_job_alert_preferences_owner_delete on public.tc_job_alert_preferences;
create policy tc_job_alert_preferences_owner_delete
  on public.tc_job_alert_preferences for delete to authenticated
  using ((select auth.uid()) = user_id);
