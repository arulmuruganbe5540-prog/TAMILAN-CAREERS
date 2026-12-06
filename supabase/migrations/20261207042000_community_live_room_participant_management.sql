create or replace function private.tc_live_room_list_participants(p_room_id uuid)
returns table(participant_id uuid,user_id uuid,display_name text,approved_at timestamptz)
language plpgsql
security definer
set search_path=''
as $function$
declare v_user uuid:=auth.uid();
begin
 if v_user is null then raise exception 'Authentication required'; end if;
 if private.tc_is_user_restricted(v_user) then raise exception 'Community access is restricted'; end if;
 if not exists(select 1 from public.tc_social_live_rooms r where r.id=p_room_id and r.host_id=v_user) then
  raise exception 'Only the session host can view participants';
 end if;
 return query
 select p.id,p.user_id,coalesce(nullif(btrim(cp.display_name),''),'Community member'),p.decided_at
 from public.tc_social_live_room_participants p
 left join public.tc_chat_profiles cp on cp.user_id=p.user_id
 where p.room_id=p_room_id and p.status='approved'
 order by p.decided_at asc nulls last
 limit 100;
end
$function$;

create or replace function public.tc_social_live_list_participants(p_room_id uuid)
returns table(participant_id uuid,user_id uuid,display_name text,approved_at timestamptz)
language sql security invoker set search_path=public,pg_temp
as $function$ select * from private.tc_live_room_list_participants(p_room_id) $function$;

revoke all on function public.tc_social_live_list_participants(uuid) from public,anon;
grant execute on function public.tc_social_live_list_participants(uuid) to authenticated;
grant usage on schema private to authenticated;
grant execute on function private.tc_live_room_list_participants(uuid) to authenticated;
