-- Daily staff income/expense entries for the private wholesale module.
-- Only the configured staff phone is allowed; Super Admin access remains governed by private.is_super_admin().
alter table public.wholesale_staff
  drop constraint if exists wholesale_staff_only_allowed_number;
alter table public.wholesale_staff
  add constraint wholesale_staff_only_allowed_number check (phone = '+919578551754');

create table if not exists public.wholesale_daily_entries (
  id uuid primary key default gen_random_uuid(),
  entry_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  shop_id smallint not null check (shop_id in (1,2)),
  staff_phone text not null references public.wholesale_staff(phone),
  income numeric(14,2) not null default 0 check (income >= 0),
  expense numeric(14,2) not null default 0 check (expense >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(entry_date, shop_id)
);

create unique index if not exists wholesale_daily_entries_entry_date_shop_id_key
  on public.wholesale_daily_entries(entry_date, shop_id);

alter table public.wholesale_daily_entries enable row level security;

drop policy if exists wholesale_daily_entries_super_admin_all on public.wholesale_daily_entries;
create policy wholesale_daily_entries_super_admin_all
  on public.wholesale_daily_entries for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

drop policy if exists wholesale_daily_entries_staff_select on public.wholesale_daily_entries;
create policy wholesale_daily_entries_staff_select
  on public.wholesale_daily_entries for select to authenticated
  using (
    staff_phone = (select auth.jwt() ->> 'phone')
    and exists (
      select 1 from public.wholesale_staff s
      where s.phone = (select auth.jwt() ->> 'phone')
        and s.shop_id = wholesale_daily_entries.shop_id
        and s.is_active = true
    )
  );

drop policy if exists wholesale_daily_entries_staff_insert on public.wholesale_daily_entries;
create policy wholesale_daily_entries_staff_insert
  on public.wholesale_daily_entries for insert to authenticated
  with check (
    entry_date = ((now() at time zone 'Asia/Kolkata')::date)
    and staff_phone = (select auth.jwt() ->> 'phone')
    and exists (
      select 1 from public.wholesale_staff s
      where s.phone = (select auth.jwt() ->> 'phone')
        and s.shop_id = wholesale_daily_entries.shop_id
        and s.is_active = true
    )
  );

drop policy if exists wholesale_daily_entries_staff_update on public.wholesale_daily_entries;
create policy wholesale_daily_entries_staff_update
  on public.wholesale_daily_entries for update to authenticated
  using (
    entry_date = ((now() at time zone 'Asia/Kolkata')::date)
    and staff_phone = (select auth.jwt() ->> 'phone')
    and exists (
      select 1 from public.wholesale_staff s
      where s.phone = (select auth.jwt() ->> 'phone')
        and s.shop_id = wholesale_daily_entries.shop_id
        and s.is_active = true
    )
  )
  with check (
    entry_date = ((now() at time zone 'Asia/Kolkata')::date)
    and staff_phone = (select auth.jwt() ->> 'phone')
    and exists (
      select 1 from public.wholesale_staff s
      where s.phone = (select auth.jwt() ->> 'phone')
        and s.shop_id = wholesale_daily_entries.shop_id
        and s.is_active = true
    )
  );

grant select, insert, update on public.wholesale_daily_entries to authenticated;
grant select on public.wholesale_staff to authenticated;
