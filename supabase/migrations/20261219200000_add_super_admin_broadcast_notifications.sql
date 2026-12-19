create or replace function public.tc_send_broadcast_notification(
  p_title text,
  p_body text,
  p_target_url text default null
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
  v_url text;
begin
  if (select auth.uid()) is null or not exists (
    select 1 from public.admin_roles
    where user_id = (select auth.uid()) and role = 'super_admin'
  ) then
    raise exception 'Super Admin access required' using errcode = '42501';
  end if;
  if p_title is null or length(trim(p_title)) not between 1 and 120 then
    raise exception 'Title must be between 1 and 120 characters' using errcode = '22023';
  end if;
  if p_body is null or length(trim(p_body)) not between 1 and 1000 then
    raise exception 'Message must be between 1 and 1000 characters' using errcode = '22023';
  end if;
  v_url := nullif(trim(coalesce(p_target_url, '')), '');
  if v_url is not null and (length(v_url) > 2048 or v_url !~ '^https://') then
    raise exception 'Target URL must be a valid HTTPS URL' using errcode = '22023';
  end if;
  insert into public.notifications (user_id, title, body, target_url)
  select u.id, trim(p_title), trim(p_body), v_url
  from auth.users u
  where u.email_confirmed_at is not null and u.deleted_at is null;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke execute on function public.tc_send_broadcast_notification(text, text, text) from public, anon;
grant execute on function public.tc_send_broadcast_notification(text, text, text) to authenticated;
