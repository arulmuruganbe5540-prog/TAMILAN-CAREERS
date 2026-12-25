create table if not exists public.wholesale_shop_operating_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default ((now() at time zone 'Asia/Kolkata')::date),
  shop_id smallint not null check (shop_id in (1,2)),
  expense_category text not null check (expense_category in ('rent','electricity','wages','daily_misc','other')),
  amount numeric(14,2) not null check (amount > 0),
  description text not null default '',
  created_at timestamptz not null default now()
);
create index if not exists wholesale_shop_operating_expenses_date_shop_idx
  on public.wholesale_shop_operating_expenses(expense_date,shop_id);
alter table public.wholesale_shop_operating_expenses enable row level security;
revoke all on table public.wholesale_shop_operating_expenses from anon, authenticated;
grant select,insert,update,delete on table public.wholesale_shop_operating_expenses to authenticated;
drop policy if exists "Super Admin manages wholesale shop operating expenses" on public.wholesale_shop_operating_expenses;
create policy "Super Admin manages wholesale shop operating expenses"
on public.wholesale_shop_operating_expenses for all to authenticated
using (private.is_super_admin()) with check (private.is_super_admin());
