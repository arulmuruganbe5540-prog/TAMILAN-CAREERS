-- Private wholesale load purchase and shop-wise selling prices.
create table if not exists public.wholesale_loads (
  id uuid primary key default gen_random_uuid(),
  load_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  supplier_name text not null default '',
  freight_cost numeric(14,2) not null default 0 check (freight_cost >= 0),
  other_cost numeric(14,2) not null default 0 check (other_cost >= 0),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wholesale_load_items (
  id uuid primary key default gen_random_uuid(),
  load_id uuid not null references public.wholesale_loads(id) on delete cascade,
  product_name text not null,
  grade_name text not null default '',
  quantity_kg numeric(14,3) not null check (quantity_kg > 0),
  purchase_price_per_kg numeric(14,2) not null check (purchase_price_per_kg >= 0),
  shop1_allocated_kg numeric(14,3) not null default 0 check (shop1_allocated_kg >= 0),
  shop2_allocated_kg numeric(14,3) not null default 0 check (shop2_allocated_kg >= 0),
  shop1_selling_price_per_kg numeric(14,2) not null default 0 check (shop1_selling_price_per_kg >= 0),
  shop2_selling_price_per_kg numeric(14,2) not null default 0 check (shop2_selling_price_per_kg >= 0),
  created_at timestamptz not null default now(),
  constraint wholesale_load_item_allocation_not_over_qty
    check (shop1_allocated_kg + shop2_allocated_kg <= quantity_kg)
);

create index if not exists wholesale_loads_load_date_idx on public.wholesale_loads(load_date desc);
create index if not exists wholesale_load_items_load_id_idx on public.wholesale_load_items(load_id);

alter table public.wholesale_loads enable row level security;
alter table public.wholesale_load_items enable row level security;

drop policy if exists wholesale_loads_super_admin_all on public.wholesale_loads;
create policy wholesale_loads_super_admin_all on public.wholesale_loads
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

drop policy if exists wholesale_load_items_super_admin_all on public.wholesale_load_items;
create policy wholesale_load_items_super_admin_all on public.wholesale_load_items
  for all to authenticated
  using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

revoke all on public.wholesale_loads, public.wholesale_load_items from anon, authenticated;
grant select, insert, update, delete on public.wholesale_loads, public.wholesale_load_items to authenticated;