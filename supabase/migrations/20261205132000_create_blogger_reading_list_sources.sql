create table if not exists public.blogger_reading_list_sources (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 1 and 180),
  feed_url text not null unique check (feed_url ~ '^https://'),
  website_url text check (website_url is null or website_url ~ '^https://'),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.blogger_reading_list_sources enable row level security;
revoke all on table public.blogger_reading_list_sources from anon, public;
grant select, insert, update, delete on table public.blogger_reading_list_sources to authenticated;
drop policy if exists "Super admins manage Blogger reading list sources" on public.blogger_reading_list_sources;
create policy "Super admins manage Blogger reading list sources"
on public.blogger_reading_list_sources
for all
to authenticated
using ((select private.is_super_admin()))
with check ((select private.is_super_admin()));
