-- Website-to-website calling: target a signed-in member by internal user UUID.
-- The UUID is obtained from authenticated Realtime Presence; phone numbers and email
-- addresses are not used as public calling identifiers.

create or replace function public.tc_create_call_room_by_user_id(p_target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_caller uuid := auth.uid();
  v_callee uuid;
  v_name text;
  v_room uuid;
begin
  if v_caller is null then
    raise exception 'Please sign in before calling.';
  end if;

  if p_target_user_id is null then
    raise exception 'Select an online TAMILAN CAREERS member.';
  end if;

  select u.id, coalesce(nullif(trim(p.full_name), ''), 'TAMILAN CAREERS member')
    into v_callee, v_name
  from auth.users u
  left join public.profiles p on p.id = u.id
  where u.id = p_target_user_id
  limit 1;

  if v_callee is null then
    raise exception 'This TAMILAN CAREERS account is not available.';
  end if;

  if v_callee = v_caller then
    raise exception 'You cannot call your own account.';
  end if;

  if exists (
    select 1
    from public.tc_call_rooms r
    where r.status in ('ringing', 'accepted')
      and r.created_at > now() - interval '3 minutes'
      and (r.caller_id in (v_caller, v_callee) or r.callee_id in (v_caller, v_callee))
  ) then
    raise exception 'One of these users is already in a call. Try again shortly.';
  end if;

  if (
    select count(*)
    from public.tc_call_rooms r
    where r.caller_id = v_caller
      and r.created_at > now() - interval '1 minute'
  ) >= 5 then
    raise exception 'Please wait a minute before placing another call.';
  end if;

  insert into public.tc_call_rooms(caller_id, callee_id)
  values (v_caller, v_callee)
  returning id into v_room;

  return jsonb_build_object(
    'room_id', v_room,
    'callee_id', v_callee,
    'callee_name', v_name
  );
end;
$function$;

revoke all on function public.tc_create_call_room_by_user_id(uuid) from public;
revoke all on function public.tc_create_call_room_by_user_id(uuid) from anon;
grant execute on function public.tc_create_call_room_by_user_id(uuid) to authenticated;
