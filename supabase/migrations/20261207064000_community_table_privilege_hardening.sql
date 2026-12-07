-- Least-privilege grants for Community tables.
-- Browser clients must not be able to TRUNCATE tables or create triggers/references.
-- Group membership and join-request review are controlled by validated RPCs.

begin;

do $block$
declare r record;
begin
  for r in
    select c.table_schema,c.table_name
    from information_schema.tables c
    where c.table_schema='public'
      and c.table_type='BASE TABLE'
      and (c.table_name like 'tc_chat_%' or c.table_name like 'tc_social_%')
  loop
    execute format('revoke truncate, references, trigger on table %I.%I from authenticated',r.table_schema,r.table_name);
  end loop;
end
$block$;

revoke insert, update on table public.tc_social_group_members from authenticated;
revoke insert (group_id,user_id,role,status,joined_at)
  on table public.tc_social_group_members from authenticated;
revoke update (group_id,user_id,role,status,joined_at)
  on table public.tc_social_group_members from authenticated;

revoke update on table public.tc_social_group_join_requests from authenticated;
revoke update (id,group_id,user_id,status,created_at,reviewed_at,reviewed_by)
  on table public.tc_social_group_join_requests from authenticated;

commit;
