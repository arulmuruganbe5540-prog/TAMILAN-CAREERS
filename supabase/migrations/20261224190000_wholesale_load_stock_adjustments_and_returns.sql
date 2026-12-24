create table if not exists public.wholesale_load_adjustments (
  id uuid primary key default gen_random_uuid(),
  load_item_id uuid not null references public.wholesale_load_items(id) on delete cascade,
  shop_id smallint not null check (shop_id in (1,2)),
  adjustment_type text not null check (adjustment_type in ('wastage','customer_return','supplier_return')),
  adjustment_date date not null default current_date,
  quantity_kg numeric(12,3) not null check (quantity_kg > 0),
  refund_amount numeric(14,2) not null default 0 check (refund_amount >= 0),
  reason text not null,
  created_at timestamptz not null default now()
);
alter table public.wholesale_load_adjustments enable row level security;
revoke all on table public.wholesale_load_adjustments from anon, authenticated;
grant select, insert, update, delete on table public.wholesale_load_adjustments to authenticated;
drop policy if exists "Super Admin manages wholesale load adjustments" on public.wholesale_load_adjustments;
create policy "Super Admin manages wholesale load adjustments"
on public.wholesale_load_adjustments for all to authenticated
using (private.is_super_admin()) with check (private.is_super_admin());
create or replace function private.wholesale_check_load_adjustment()
returns trigger language plpgsql
set search_path = pg_catalog, public, private
as $$
declare
  v_allocated numeric(12,3);
  v_sold numeric(12,3);
  v_customer_returns numeric(12,3);
  v_reductions numeric(12,3);
  v_available numeric(12,3);
begin
  select case when new.shop_id = 1 then shop1_allocated_kg else shop2_allocated_kg end
    into v_allocated
  from public.wholesale_load_items where id = new.load_item_id for update;
  if not found then raise exception 'Load item not found'; end if;
  select coalesce(sum(quantity_kg),0) into v_sold
  from public.wholesale_load_sales
  where load_item_id = new.load_item_id and shop_id = new.shop_id;
  select
    coalesce(sum(quantity_kg) filter (where adjustment_type = 'customer_return'),0),
    coalesce(sum(quantity_kg) filter (where adjustment_type in ('wastage','supplier_return')),0)
  into v_customer_returns, v_reductions
  from public.wholesale_load_adjustments
  where load_item_id = new.load_item_id and shop_id = new.shop_id
    and (tg_op <> 'UPDATE' or id <> old.id);
  if new.adjustment_type = 'customer_return' then
    if new.quantity_kg > v_sold - v_customer_returns then
      raise exception 'Customer return cannot exceed sold quantity not already returned';
    end if;
  else
    v_available := v_allocated - v_sold - v_reductions + v_customer_returns;
    if new.quantity_kg > v_available then
      raise exception 'Adjustment exceeds available stock (available: % kg)', greatest(v_available,0);
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists wholesale_check_load_adjustment on public.wholesale_load_adjustments;
create trigger wholesale_check_load_adjustment
before insert or update on public.wholesale_load_adjustments
for each row execute function private.wholesale_check_load_adjustment();
