-- Email notification delivery is opt-in and scoped to each authenticated user.
create table if not exists public.tc_email_notification_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email_enabled boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.tc_email_notification_preferences enable row level security;

drop policy if exists "Users manage own email notification preference" on public.tc_email_notification_preferences;
create policy "Users manage own email notification preference"
  on public.tc_email_notification_preferences
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update on public.tc_email_notification_preferences to authenticated;
revoke all on public.tc_email_notification_preferences from anon;

create table if not exists public.tc_notification_email_deliveries (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null unique references public.tc_notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  delivery_status text not null check (delivery_status in ('sending','sent','failed')),
  resend_message_id text,
  error_message text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tc_notification_email_deliveries enable row level security;
revoke all on public.tc_notification_email_deliveries from anon, authenticated;
grant all on public.tc_notification_email_deliveries to service_role;
