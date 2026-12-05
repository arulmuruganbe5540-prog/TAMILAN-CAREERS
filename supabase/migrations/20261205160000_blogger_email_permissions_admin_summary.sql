create or replace function public.get_blogger_admin_summary()
returns jsonb
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
declare
  v_roles jsonb;
  v_result jsonb;
begin
  if not private.is_super_admin() then
    raise exception 'Super Admin access required' using errcode = '42501';
  end if;

  select coalesce(jsonb_object_agg(role, role_count), '{}'::jsonb)
    into v_roles
  from (
    select role, count(*)::integer as role_count
    from public.user_roles
    group by role
  ) role_counts;

  select jsonb_build_object(
    'email_enabled_users', (select count(*)::integer from public.tc_email_notification_preferences where email_enabled = true),
    'notifications', (select count(*)::integer from public.tc_notifications),
    'deliveries_sent', (select count(*)::integer from public.tc_notification_email_deliveries where delivery_status = 'sent'),
    'deliveries_failed', (select count(*)::integer from public.tc_notification_email_deliveries where delivery_status = 'failed'),
    'deliveries_sending', (select count(*)::integer from public.tc_notification_email_deliveries where delivery_status = 'sending'),
    'roles', v_roles
  ) into v_result;

  return v_result;
end;
$$;

revoke all on function public.get_blogger_admin_summary() from public, anon;
grant execute on function public.get_blogger_admin_summary() to authenticated;
