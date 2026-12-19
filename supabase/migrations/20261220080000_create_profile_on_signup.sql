-- Ensure every newly registered Supabase Auth user receives a matching profile row.
-- Existing profiles are preserved; this migration does not rewrite or delete user data.

create or replace function public.tc_handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(
      nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(pg_catalog.split_part(coalesce(new.email, ''), '@', 1), ''),
      'Account'
    )
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

revoke all on function public.tc_handle_new_auth_user() from public, anon, authenticated;

drop trigger if exists tc_auth_user_profile_bootstrap on auth.users;

create trigger tc_auth_user_profile_bootstrap
after insert on auth.users
for each row
execute function public.tc_handle_new_auth_user();
