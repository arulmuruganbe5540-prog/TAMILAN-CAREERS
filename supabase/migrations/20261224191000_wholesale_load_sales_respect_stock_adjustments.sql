create or replace function private.wholesale_check_load_sale_quantity()
returns trigger language plpgsql
set search_path = pg_catalog, public, private
as $$
declare
  v_item public.wholesale_load_items%rowtype;
  v_alloc numeric(14,3);
  v_sold numeric(14,3);
  v_customer_returns numeric(14,3);
  v_reductions numeric(14,3);
  v_available numeric(14,3);
  v_exclude_id uuid;
begin
  v_exclude_id := case when tg_op = 'UPDATE' then old.id else null end;
  select * into v_item from public.wholesale_load_items where id = new.load_item_id for update;
  if not found then raise exception 'Load item not found'; end if;
  v_alloc := case when new.shop_id=1 then v_item.shop1_allocated_kg else v_item.shop2_allocated_kg end;
  select coalesce(sum(quantity_kg),0) into v_sold
  from public.wholesale_load_sales
  where load_item_id=new.load_item_id and shop_id=new.shop_id
    and id is distinct from v_exclude_id;
  select
    coalesce(sum(quantity_kg) filter (where adjustment_type='customer_return'),0),
    coalesce(sum(quantity_kg) filter (where adjustment_type in ('wastage','supplier_return')),0)
  into v_customer_returns, v_reductions
  from public.wholesale_load_adjustments
  where load_item_id=new.load_item_id and shop_id=new.shop_id;
  v_available := v_alloc - v_sold - v_reductions + v_customer_returns;
  if new.quantity_kg > v_available then
    raise exception 'Sale quantity exceeds available stock. Remaining: % kg', greatest(v_available,0);
  end if;
  return new;
end;
$$;
