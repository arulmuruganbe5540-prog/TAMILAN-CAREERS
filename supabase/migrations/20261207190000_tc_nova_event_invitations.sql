create table if not exists public.tc_social_event_invites (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.tc_social_events(id) on delete cascade,
  inviter_id uuid not null references auth.users(id) on delete cascade,
  invitee_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, invitee_id),
  check (inviter_id <> invitee_id)
);
create index if not exists tc_social_event_invites_invitee_idx on public.tc_social_event_invites(invitee_id,status,created_at desc);
create index if not exists tc_social_event_invites_event_idx on public.tc_social_event_invites(event_id,created_at desc);
alter table public.tc_social_event_invites enable row level security;
drop policy if exists tc_social_event_invites_read on public.tc_social_event_invites;
create policy tc_social_event_invites_read on public.tc_social_event_invites
for select to authenticated
using (
  invitee_id = (select auth.uid())
  or inviter_id = (select auth.uid())
  or exists (select 1 from public.tc_social_events e where e.id = event_id and e.host_id = (select auth.uid()))
);
drop policy if exists tc_social_event_invites_send on public.tc_social_event_invites;
create policy tc_social_event_invites_send on public.tc_social_event_invites
for insert to authenticated
with check (
  inviter_id = (select auth.uid())
  and exists (select 1 from public.tc_social_events e where e.id = event_id and e.host_id = (select auth.uid()))
  and private.tc_chat_are_friends(inviter_id, invitee_id)
);
drop policy if exists tc_social_event_invites_respond on public.tc_social_event_invites;
create policy tc_social_event_invites_respond on public.tc_social_event_invites
for update to authenticated
using (invitee_id = (select auth.uid()) and status = 'pending')
with check (invitee_id = (select auth.uid()) and status in ('accepted','declined'));
grant select,insert on public.tc_social_event_invites to authenticated;
revoke update on public.tc_social_event_invites from authenticated;
grant update (status,updated_at) on public.tc_social_event_invites to authenticated;
