-- Additive, branch-only migration. Do not apply to production without owner approval.
create table if not exists public.government_exam_update_review_events (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null,
  exam_update_id uuid not null references public.government_exam_updates(id) on delete restrict,
  event_type text not null check (event_type in ('review_submitted','review_approved','review_rejected')),
  actor_user_id uuid not null,
  evidence_url text,
  previous_values jsonb not null default '{}'::jsonb,
  proposed_values jsonb not null default '{}'::jsonb,
  decision_reason text,
  created_at timestamptz not null default now()
);
create index if not exists government_exam_update_review_events_review_idx
  on public.government_exam_update_review_events(review_id, created_at desc);
create unique index if not exists government_exam_update_review_one_decision_idx
  on public.government_exam_update_review_events(review_id)
  where event_type in ('review_approved','review_rejected');
create index if not exists government_exam_update_review_events_exam_idx
  on public.government_exam_update_review_events(exam_update_id, created_at desc);
alter table public.government_exam_update_review_events enable row level security;
revoke all on public.government_exam_update_review_events from anon, authenticated;
grant select, insert on public.government_exam_update_review_events to service_role;
create or replace function public.tc_prevent_exam_update_review_event_mutation()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'Government exam update review history is append-only';
end;
$$;
drop trigger if exists trg_prevent_exam_update_review_event_mutation
  on public.government_exam_update_review_events;
create trigger trg_prevent_exam_update_review_event_mutation
before update or delete on public.government_exam_update_review_events
for each row execute function public.tc_prevent_exam_update_review_event_mutation();
