create table if not exists public.job_candidate_research (
  id uuid primary key default gen_random_uuid(),
  candidate_type text not null check (candidate_type in ('government','private','international')),
  candidate_id uuid not null,
  candidate_title text not null,
  candidate_url text not null,
  research_status text not null default 'completed' check (research_status in ('completed','failed')),
  decision text not null check (decision in ('publish_ready','needs_more_checks','remove_from_queue')),
  confidence integer not null default 0 check (confidence between 0 and 100),
  findings jsonb not null default '{}'::jsonb,
  sources jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz not null default now()
);
create index if not exists job_candidate_research_candidate_idx
  on public.job_candidate_research(candidate_type,candidate_id,completed_at desc);
create index if not exists job_candidate_research_decision_idx
  on public.job_candidate_research(candidate_type,decision,completed_at desc);
alter table public.job_candidate_research enable row level security;
revoke all on public.job_candidate_research from anon, authenticated;
grant all on public.job_candidate_research to service_role;
comment on table public.job_candidate_research is
  'Audit trail for second-stage multi-site research of unpublished job candidates; published jobs are never deleted by this workflow.';
