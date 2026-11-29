-- Stores monitoring fingerprints separately from public exam update content.
-- This migration is additive and is not applied to any live database by this change.
create table if not exists public.government_exam_update_monitor_state (
  exam_update_id uuid primary key references public.government_exam_updates(id) on delete cascade,
  last_content_hash text,
  previous_content_hash text,
  last_checked_at timestamptz,
  last_change_detected_at timestamptz,
  last_status text not null default 'unscanned'
    check (last_status in ('unscanned','baseline','unchanged','changed','blocked')),
  last_error text,
  updated_at timestamptz not null default now()
);

create index if not exists government_exam_update_monitor_state_status_idx
  on public.government_exam_update_monitor_state(last_status, last_checked_at desc);

alter table public.government_exam_update_monitor_state enable row level security;
revoke all on public.government_exam_update_monitor_state from anon, authenticated;
grant all on public.government_exam_update_monitor_state to service_role;
