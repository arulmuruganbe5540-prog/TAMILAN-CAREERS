-- Private wholesale daily sales entry: staff can submit one daily total for their assigned shop only.
create table if not exists public.wholesale_staff (
  phone text primary key check (phone ~ '^\\+[1-9][0-9]{7,14}$'),
  shop_id smallint not null check (shop_id in (1,2)),
  display_name text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wholesale_daily_sales (
  id uuid primary key default gen_random_uuid(),
  sale_date date not null default current_date,
  shop_id smallint not null check (shop_id in (1,2)),
  amount numeric(14,2) not null check (amount >= 0),
  entered_by_phone text not null references public.wholesale_staff(phone),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sale_date, shop_id)
);

alter table public.wholesale_staff enable row level security;
alter table public.wholesale_daily_sales enable row level security;

drop policy if exists wholesale_staff_super_admin_all on public.wholesale_staff;
create policy wholesale_staff_super_admin_all on public.wholesale_staff
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

drop policy if exists wholesale_staff_self_read on public.wholesale_staff;
create policy wholesale_staff_self_read on public.wholesale_staff
  for select to authenticated
  using (phone = (select auth.jwt() ->> 'phone') and is_active = true);

drop policy if exists wholesale_sales_super_admin_all on public.wholesale_daily_sales;
create policy wholesale_sales_super_admin_all on public.wholesale_daily_sales
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

drop policy if exists wholesale_sales_staff_insert_today on public.wholesale_daily_sales;
create policy wholesale_sales_staff_insert_today on public.wholesale_daily_sales
  for insert to authenticated
  with check (
    sale_date = current_date
    and entered_by_phone = (select auth.jwt() ->> 'phone')
    and exists (
      select 1 from public.wholesale_staff s
      where s.phone = (select auth.jwt() ->> 'phone')
        and s.shop_id = wholesale_daily_sales.shop_id
        and s.is_active = true
    )
  );

drop policy if exists wholesale_sales_staff_read_own on public.wholesale_daily_sales;
create policy wholesale_sales_staff_read_own on public.wholesale_daily_sales
  for select to authenticated
  using (entered_by_phone = (select auth.jwt() ->> 'phone'));

grant select, insert, update, delete on public.wholesale_staff to authenticated;
grant select, insert, update, delete on public.wholesale_daily_sales to authenticated;
