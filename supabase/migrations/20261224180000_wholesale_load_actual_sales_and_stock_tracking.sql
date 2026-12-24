create table if not exists public.wholesale_load_sales (
  id uuid primary key default gen_random_uuid(),
  load_item_id uuid not null references public.wholesale_load_items(id) on delete cascade,
  sale_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  shop_id smallint not null check (shop_id in (1,2)),
  quantity_kg numeric(14,3) not null check (quantity_kg > 0),
  sale_price_per_kg numeric(14,2) not null check (sale_price_per_kg >= 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists wholesale_load_sales_item_shop_date_idx on public.wholesale_load_sales(load_item_id,shop_id,sale_date);
create or replace function private.wholesale_check_load_sale_quantity()
returns trigger language plpgsql security definer set search_path=public,private,pg_temp as $$
declare
  v_item public.wholesale_load_items%rowtype;
  v_alloc numeric(14,3);
  v_sold numeric(14,3);
begin
  select * into v_item from public.wholesale_load_items where id=new.load_item_id for update;
  if not found then raise exception 'Load item not found'; end if;
  v_alloc := case when new.shop_id=1 then v_item.shop1_allocated_kg else v_item.shop2_allocated_kg end;
  select coalesce(sum(quantity_kg),0) into v_sold
    from public.wholesale_load_sales
    where load_item_id=new.load_item_id and shop_id=new.shop_id
      and (tg_op <> 'UPDATE' or id <> new.id);
  if v_sold + new.quantity_kg > v_alloc then
    raise exception 'Sale quantity exceeds allocated stock. Remaining: % kg', greatest(v_alloc-v_sold,0);
  end if;
  return new;
end $$;
drop trigger if exists wholesale_check_load_sale_quantity on public.wholesale_load_sales;
create trigger wholesale_check_load_sale_quantity before insert or update of load_item_id,shop_id,quantity_kg on public.wholesale_load_sales
for each row execute function private.wholesale_check_load_sale_quantity();
alter table public.wholesale_load_sales enable row level security;
drop policy if exists wholesale_load_sales_super_admin_all on public.wholesale_load_sales;
create policy wholesale_load_sales_super_admin_all on public.wholesale_load_sales
for all to authenticated using ((select private.is_super_admin())) with check ((select private.is_super_admin()));
revoke all on public.wholesale_load_sales from anon,authenticated;
grant select,insert,update,delete on public.wholesale_load_sales to authenticated;