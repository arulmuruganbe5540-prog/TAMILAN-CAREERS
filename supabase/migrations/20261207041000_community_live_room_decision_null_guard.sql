-- Reject NULL decision values explicitly; the UI only sends approved or rejected.
create or replace function private.tc_live_room_decide_request(p_room_id uuid,p_participant_id uuid,p_decision text)
returns text
language plpgsql
security definer
set search_path=''
as $function$
declare
 v_user uuid:=auth.uid();
 v_room public.tc_social_live_rooms%rowtype;
 v_participant public.tc_social_live_room_participants%rowtype;
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if private.tc_is_user_restricted(v_user) then raise exception 'Community access is restricted'; end if;
 if p_decision is null or p_decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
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
end
$function$;
