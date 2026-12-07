-- Harden community relationship helpers and keep privileged group review logic
-- out of the exposed public RPC schema.

begin;

alter function public.tc_chat_are_friends(uuid,uuid) set schema private;
alter function public.tc_chat_is_group_admin(uuid,uuid) set schema private;
alter function public.tc_chat_is_group_member(uuid,uuid) set schema private;
alter function public.tc_social_review_group_request(uuid,boolean) set schema private;

create or replace function private.tc_chat_are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select auth.uid() is not null
     and (auth.uid() = a or auth.uid() = b)
     and exists (
       select 1 from public.tc_chat_friend_requests f
       where ((f.sender_id=a and f.receiver_id=b) or (f.sender_id=b and f.receiver_id=a))
         and f.status='accepted'
     );
$function$;

create or replace function private.tc_chat_is_group_admin(g uuid, u uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select auth.uid() is not null and auth.uid()=u
     and exists (
       select 1 from public.tc_social_group_members m
       where m.group_id=g and m.user_id=u and m.status='active'
         and m.role in ('owner','admin','moderator')
     );
$function$;

create or replace function private.tc_chat_is_group_member(g uuid, u uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select auth.uid() is not null and auth.uid()=u
     and exists (
       select 1 from public.tc_social_group_members m
       where m.group_id=g and m.user_id=u and m.status='active'
     );
$function$;

create or replace function private.tc_chat_can_access_thread(p_thread_id uuid, p_user_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $function$
  select auth.uid() = p_user_id
    and not private.tc_is_user_restricted(p_user_id)
    and exists (
      select 1
      from public.tc_chat_threads t
      join public.tc_chat_members mine
        on mine.thread_id=t.id and mine.user_id=p_user_id
      where t.id=p_thread_id
        and (
          t.thread_type='group'
          or exists (
            select 1 from public.tc_chat_members peer
            where peer.thread_id=t.id and peer.user_id<>p_user_id
              and private.tc_chat_are_friends(p_user_id,peer.user_id)
              and not exists (
                select 1 from public.tc_chat_blocks b
                where (b.blocker_id=p_user_id and b.blocked_id=peer.user_id)
                   or (b.blocker_id=peer.user_id and b.blocked_id=p_user_id)
              )
          )
        )
    );
$function$;

create or replace function private.tc_live_room_request_join(p_room_id uuid)
returns text language plpgsql security definer set search_path = ''
as $function$
declare
  v_user uuid := auth.uid();
  v_room public.tc_social_live_rooms%rowtype;
  v_status text;
begin
  if v_user is null then raise exception 'Authentication required'; end if;
  if private.tc_is_user_restricted(v_user) then raise exception 'Community access is restricted'; end if;
  select * into v_room from public.tc_social_live_rooms
  where id=p_room_id and status in ('scheduled','live') for update;
  if not found then raise exception 'Live session is not available'; end if;
  if v_room.host_id=v_user then raise exception 'Host cannot request to join their own session'; end if;
  if v_room.room_visibility='private' then raise exception 'This session is private'; end if;
  if v_room.room_visibility='friends'
     and not private.tc_chat_are_friends(v_room.host_id,v_user) then
    raise exception 'This session is for friends only';
  end if;
  if exists (
    select 1 from public.tc_chat_blocks b
    where (b.blocker_id=v_user and b.blocked_id=v_room.host_id)
       or (b.blocker_id=v_room.host_id and b.blocked_id=v_user)
  ) then raise exception 'This session is unavailable'; end if;
  insert into public.tc_social_live_room_participants(room_id,user_id,status)
  values (p_room_id,v_user,'requested')
  on conflict (room_id,user_id) do update
    set status='requested',requested_at=now(),decided_at=null,
        decided_by=null,left_at=null,updated_at=now()
    where public.tc_social_live_room_participants.status in ('rejected','left','removed')
  returning status into v_status;
  if v_status is null then
    select status into v_status from public.tc_social_live_room_participants
    where room_id=p_room_id and user_id=v_user;
  end if;
  return v_status;
end;
$function$;

create or replace function private.tc_social_review_group_request(p_request_id uuid,p_approve boolean)
returns void language plpgsql security definer set search_path = ''
as $function$
declare v_group uuid; v_user uuid;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  select group_id,user_id into v_group,v_user
  from public.tc_social_group_join_requests where id=p_request_id for update;
  if v_group is null then raise exception 'Request not found'; end if;
  if not private.tc_chat_is_group_admin(v_group,auth.uid()) then
    raise exception 'Group admin permission required';
  end if;
  update public.tc_social_group_join_requests
  set status=case when p_approve then 'approved' else 'declined' end,
      reviewed_at=now(),reviewed_by=auth.uid()
  where id=p_request_id;
  if p_approve then
    insert into public.tc_social_group_members(group_id,user_id,role,status)
    values(v_group,v_user,'member','active')
    on conflict(group_id,user_id) do update set status='active';
  end if;
end;
$function$;

create or replace function public.tc_social_review_group_request(p_request_id uuid,p_approve boolean)
returns void language sql security invoker set search_path = ''
as $function$
  select private.tc_social_review_group_request(p_request_id,p_approve);
$function$;

revoke all on function private.tc_chat_are_friends(uuid,uuid) from public,anon;
revoke all on function private.tc_chat_is_group_admin(uuid,uuid) from public,anon;
revoke all on function private.tc_chat_is_group_member(uuid,uuid) from public,anon;
revoke all on function private.tc_social_review_group_request(uuid,boolean) from public,anon;
revoke all on function public.tc_social_review_group_request(uuid,boolean) from public,anon;
grant usage on schema private to authenticated;
grant execute on function private.tc_chat_are_friends(uuid,uuid) to authenticated;
grant execute on function private.tc_chat_is_group_admin(uuid,uuid) to authenticated;
grant execute on function private.tc_chat_is_group_member(uuid,uuid) to authenticated;
grant execute on function private.tc_social_review_group_request(uuid,boolean) to authenticated;
grant execute on function public.tc_social_review_group_request(uuid,boolean) to authenticated;

commit;
