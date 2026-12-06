create table if not exists public.tc_social_live_room_participants (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.tc_social_live_rooms(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'requested' check (status in ('requested','approved','rejected','left','removed')),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references auth.users(id) on delete set null,
  left_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (room_id,user_id),
  check (decided_by is null or decided_at is not null)
);
create index if not exists tc_live_room_participants_room_status_idx on public.tc_social_live_room_participants(room_id,status,requested_at desc);
create index if not exists tc_live_room_participants_user_status_idx on public.tc_social_live_room_participants(user_id,status,updated_at desc);
alter table public.tc_social_live_room_participants enable row level security;
revoke all on public.tc_social_live_room_participants from public, anon, authenticated;
grant select on public.tc_social_live_room_participants to authenticated;
drop policy if exists tc_live_room_participants_read_owner_or_host on public.tc_social_live_room_participants;
create policy tc_live_room_participants_read_owner_or_host on public.tc_social_live_room_participants
for select to authenticated
using (not private.tc_is_user_restricted((select auth.uid())) and
  (user_id=(select auth.uid()) or exists(select 1 from public.tc_social_live_rooms r where r.id=room_id and r.host_id=(select auth.uid()))));

create or replace function private.tc_live_room_request_join(p_room_id uuid) returns text
language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_room public.tc_social_live_rooms%rowtype; v_status text;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if private.tc_is_user_restricted(v_user) then raise exception 'Community access is restricted'; end if;
 select * into v_room from public.tc_social_live_rooms where id=p_room_id and status in ('scheduled','live') for update;
 if not found then raise exception 'Live session is not available'; end if;
 if v_room.host_id=v_user then raise exception 'Host cannot request to join their own session'; end if;
 if v_room.room_visibility='private' then raise exception 'This session is private'; end if;
 if v_room.room_visibility='friends' and not public.tc_chat_are_friends(v_room.host_id,v_user) then raise exception 'This session is for friends only'; end if;
 if exists(select 1 from public.tc_chat_blocks b where (b.blocker_id=v_user and b.blocked_id=v_room.host_id) or (b.blocker_id=v_room.host_id and b.blocked_id=v_user)) then raise exception 'This session is unavailable'; end if;
 insert into public.tc_social_live_room_participants(room_id,user_id,status) values(p_room_id,v_user,'requested')
 on conflict(room_id,user_id) do update set status='requested',requested_at=now(),decided_at=null,decided_by=null,left_at=null,updated_at=now()
 where public.tc_social_live_room_participants.status in ('rejected','left','removed')
 returning status into v_status;
 if v_status is null then select status into v_status from public.tc_social_live_room_participants where room_id=p_room_id and user_id=v_user; end if;
 return v_status;
end $function$;

create or replace function private.tc_live_room_decide_request(p_room_id uuid,p_participant_id uuid,p_decision text) returns text
language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_room public.tc_social_live_rooms%rowtype; v_participant public.tc_social_live_room_participants%rowtype;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if private.tc_is_user_restricted(v_user) then raise exception 'Community access is restricted'; end if;
 if p_decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
 select * into v_room from public.tc_social_live_rooms where id=p_room_id for update;
 if not found or v_room.host_id<>v_user then raise exception 'Only the session host can decide requests'; end if;
 if v_room.status not in ('scheduled','live') then raise exception 'Session is not accepting participants'; end if;
 select * into v_participant from public.tc_social_live_room_participants where id=p_participant_id and room_id=p_room_id and status='requested' for update;
 if not found then raise exception 'Join request is no longer pending'; end if;
 if p_decision='approved' then
  if private.tc_is_user_restricted(v_participant.user_id) then raise exception 'This member cannot join the community session'; end if;
  if exists(select 1 from public.tc_chat_blocks b where (b.blocker_id=v_user and b.blocked_id=v_participant.user_id) or (b.blocker_id=v_participant.user_id and b.blocked_id=v_user)) then raise exception 'This member cannot join the session'; end if;
 end if;
 update public.tc_social_live_room_participants set status=p_decision,decided_at=now(),decided_by=v_user,updated_at=now() where id=p_participant_id;
 return p_decision;
end $function$;

create or replace function private.tc_live_room_list_requests(p_room_id uuid)
returns table(participant_id uuid,user_id uuid,display_name text,requested_at timestamptz)
language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if private.tc_is_user_restricted(v_user) then raise exception 'Community access is restricted'; end if;
 if not exists(select 1 from public.tc_social_live_rooms r where r.id=p_room_id and r.host_id=v_user) then raise exception 'Only the session host can view join requests'; end if;
 return query select p.id,p.user_id,coalesce(nullif(btrim(cp.display_name),''),'Community member'),p.requested_at
 from public.tc_social_live_room_participants p left join public.tc_chat_profiles cp on cp.user_id=p.user_id
 where p.room_id=p_room_id and p.status='requested' order by p.requested_at asc limit 50;
end $function$;

create or replace function private.tc_live_room_leave(p_room_id uuid) returns boolean
language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_count integer;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if private.tc_is_user_restricted(v_user) then raise exception 'Community access is restricted'; end if;
 update public.tc_social_live_room_participants set status='left',left_at=now(),updated_at=now()
 where room_id=p_room_id and user_id=v_user and status in ('requested','approved');
 get diagnostics v_count=row_count; return v_count>0;
end $function$;

create or replace function private.tc_live_room_remove_participant(p_room_id uuid,p_participant_id uuid) returns boolean
language plpgsql security definer set search_path=''
as $function$
declare v_user uuid:=auth.uid(); v_count integer;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if private.tc_is_user_restricted(v_user) then raise exception 'Community access is restricted'; end if;
 if not exists(select 1 from public.tc_social_live_rooms r where r.id=p_room_id and r.host_id=v_user) then raise exception 'Only the session host can remove participants'; end if;
 update public.tc_social_live_room_participants set status='removed',left_at=now(),updated_at=now()
 where id=p_participant_id and room_id=p_room_id and status='approved';
 get diagnostics v_count=row_count; return v_count>0;
end $function$;

create or replace function public.tc_social_live_request_join(p_room_id uuid) returns text language sql security invoker set search_path=public,pg_temp as $function$ select private.tc_live_room_request_join(p_room_id) $function$;
create or replace function public.tc_social_live_decide_request(p_room_id uuid,p_participant_id uuid,p_decision text) returns text language sql security invoker set search_path=public,pg_temp as $function$ select private.tc_live_room_decide_request(p_room_id,p_participant_id,p_decision) $function$;
create or replace function public.tc_social_live_list_requests(p_room_id uuid) returns table(participant_id uuid,user_id uuid,display_name text,requested_at timestamptz) language sql security invoker set search_path=public,pg_temp as $function$ select * from private.tc_live_room_list_requests(p_room_id) $function$;
create or replace function public.tc_social_live_leave(p_room_id uuid) returns boolean language sql security invoker set search_path=public,pg_temp as $function$ select private.tc_live_room_leave(p_room_id) $function$;
create or replace function public.tc_social_live_remove_participant(p_room_id uuid,p_participant_id uuid) returns boolean language sql security invoker set search_path=public,pg_temp as $function$ select private.tc_live_room_remove_participant(p_room_id,p_participant_id) $function$;

revoke all on function public.tc_social_live_request_join(uuid) from public,anon;
revoke all on function public.tc_social_live_decide_request(uuid,uuid,text) from public,anon;
revoke all on function public.tc_social_live_list_requests(uuid) from public,anon;
revoke all on function public.tc_social_live_leave(uuid) from public,anon;
revoke all on function public.tc_social_live_remove_participant(uuid,uuid) from public,anon;
grant execute on function public.tc_social_live_request_join(uuid) to authenticated;
grant execute on function public.tc_social_live_decide_request(uuid,uuid,text) to authenticated;
grant execute on function public.tc_social_live_list_requests(uuid) to authenticated;
grant execute on function public.tc_social_live_leave(uuid) to authenticated;
grant execute on function public.tc_social_live_remove_participant(uuid,uuid) to authenticated;
grant usage on schema private to authenticated;
grant execute on function private.tc_live_room_request_join(uuid) to authenticated;
grant execute on function private.tc_live_room_decide_request(uuid,uuid,text) to authenticated;
grant execute on function private.tc_live_room_list_requests(uuid) to authenticated;
grant execute on function private.tc_live_room_leave(uuid) to authenticated;
grant execute on function private.tc_live_room_remove_participant(uuid,uuid) to authenticated;
