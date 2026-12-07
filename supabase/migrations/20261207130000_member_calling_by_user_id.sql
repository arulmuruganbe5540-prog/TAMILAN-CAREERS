-- Website-only member calling: address members by authenticated user UUID, never by phone number.
create or replace function public.tc_create_call_room_for_member(p_target_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_caller uuid := auth.uid();
  v_name text;
  v_room uuid;
  v_month date := date_trunc('month', now() at time zone 'UTC')::date;
  v_caller_used integer := 0;
  v_target_used integer := 0;
  v_caller_premium boolean := false;
  v_target_premium boolean := false;
begin
  if v_caller is null then raise exception 'Sign in required'; end if;
  if p_target_user_id is null or p_target_user_id = v_caller then
    raise exception 'Choose another TAMILAN CAREERS member';
  end if;

  select coalesce(p.full_name, 'TAMILAN CAREERS member')
    into v_name
  from public.profiles p
  where p.id = p_target_user_id
    and coalesce(p.account_status, 'active') = 'active';

  if not found then raise exception 'This member is not available'; end if;

  select coalesce(u.seconds_used, 0) into v_caller_used
  from public.tc_call_monthly_usage u
  where u.user_id = v_caller and u.month_start = v_month;
  select coalesce(u.seconds_used, 0) into v_target_used
  from public.tc_call_monthly_usage u
  where u.user_id = p_target_user_id and u.month_start = v_month;

  select coalesce(s.plan_code = 'premium' and s.status = 'active' and s.expires_at > now(), false)
    into v_caller_premium
  from public.tc_call_subscriptions s where s.user_id = v_caller;
  select coalesce(s.plan_code = 'premium' and s.status = 'active' and s.expires_at > now(), false)
    into v_target_premium
  from public.tc_call_subscriptions s where s.user_id = p_target_user_id;

  if coalesce(v_caller_used, 0) >= 36000 and not coalesce(v_caller_premium, false) then
    raise exception 'Your monthly free calling allowance has been used';
  end if;
  if coalesce(v_target_used, 0) >= 36000 and not coalesce(v_target_premium, false) then
    raise exception 'This member is not available for calls right now';
  end if;

  if exists (
    select 1 from public.tc_call_rooms r
    where r.status in ('ringing', 'accepted')
      and r.created_at > now() - interval '3 minutes'
      and (r.caller_id in (v_caller, p_target_user_id)
        or r.callee_id in (v_caller, p_target_user_id))
  ) then
    raise exception 'One of these members is already on a call';
  end if;

  if (select count(*) from public.tc_call_rooms r
      where r.caller_id = v_caller and r.created_at > now() - interval '1 minute') >= 5 then
    raise exception 'Please wait before placing another call';
  end if;

  insert into public.tc_call_rooms(caller_id, callee_id, status)
  values (v_caller, p_target_user_id, 'ringing')
  returning id into v_room;

  return jsonb_build_object(
    'room_id', v_room,
    'callee_id', p_target_user_id,
    'callee_name', v_name
  );
end;
$function$;

revoke all on function public.tc_create_call_room_for_member(uuid) from public, anon;
grant execute on function public.tc_create_call_room_for_member(uuid) to authenticated;



-- Return only active member IDs and display names; never expose email or phone.
create or replace function public.tc_list_call_members()
returns table(member_id uuid, display_name text)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  return query
  select p.id,
         coalesce(nullif(btrim(p.full_name), ''), 'TAMILAN CAREERS member')::text
  from public.profiles p
  where p.id <> auth.uid()
    and coalesce(p.account_status, 'active') = 'active'
  order by coalesce(nullif(btrim(p.full_name), ''), 'TAMILAN CAREERS member')
  limit 200;
end;
$function$;

revoke all on function public.tc_list_call_members() from public, anon;
grant execute on function public.tc_list_call_members() to authenticated;

-- Only authenticated members may view or publish online-presence metadata.
create policy "TC signed-in members read online presence"
on realtime.messages
for select
to authenticated
using (
  extension = 'presence'
  and realtime.topic() = 'tc-online-members'
);

create policy "TC signed-in members publish online presence"
on realtime.messages
for insert
to authenticated
with check (
  extension = 'presence'
  and realtime.topic() = 'tc-online-members'
);
