-- Per-device Web Push subscriptions. Delivery credentials are configured separately and never stored in browser code.
begin;
create table if not exists public.tc_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  expiration_time bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.tc_push_subscriptions enable row level security;
drop policy if exists tc_push_subscriptions_select_own on public.tc_push_subscriptions;
create policy tc_push_subscriptions_select_own on public.tc_push_subscriptions
  for select to authenticated
  using (user_id = (select auth.uid()) and not private.tc_is_user_restricted((select auth.uid())));
drop policy if exists tc_push_subscriptions_insert_own on public.tc_push_subscriptions;
create policy tc_push_subscriptions_insert_own on public.tc_push_subscriptions
  for insert to authenticated
  with check (user_id = (select auth.uid()) and not private.tc_is_user_restricted((select auth.uid())));
drop policy if exists tc_push_subscriptions_update_own on public.tc_push_subscriptions;
create policy tc_push_subscriptions_update_own on public.tc_push_subscriptions
  for update to authenticated
  using (user_id = (select auth.uid()) and not private.tc_is_user_restricted((select auth.uid())))
  with check (user_id = (select auth.uid()) and not private.tc_is_user_restricted((select auth.uid())));
drop policy if exists tc_push_subscriptions_delete_own on public.tc_push_subscriptions;
create policy tc_push_subscriptions_delete_own on public.tc_push_subscriptions
  for delete to authenticated
  using (user_id = (select auth.uid()) and not private.tc_is_user_restricted((select auth.uid())));
revoke all privileges on table public.tc_push_subscriptions from anon, authenticated, service_role;
grant select, insert, update, delete on table public.tc_push_subscriptions to authenticated;
grant select, insert, update, delete on table public.tc_push_subscriptions to service_role;
commit;
