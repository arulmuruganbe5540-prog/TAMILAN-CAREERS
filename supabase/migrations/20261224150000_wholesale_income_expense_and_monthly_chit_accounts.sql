-- Extend private wholesale accounting with daily income/expense and monthly chit ledger.
alter table public.wholesale_daily_sales
  add column if not exists income numeric(14,2) not null default 0 check (income >= 0),
  add column if not exists expense numeric(14,2) not null default 0 check (expense >= 0);

update public.wholesale_daily_sales
set income = amount
where income = 0 and amount > 0;

create table if not exists public.wholesale_chit_accounts (
  id uuid primary key default gen_random_uuid(),
  chit_name text not null,
  monthly_amount numeric(14,2) not null check (monthly_amount >= 0),
  total_months integer not null check (total_months > 0),
  start_month date not null,
  received boolean not null default false,
  received_amount numeric(14,2) not null default 0 check (received_amount >= 0),
  notes text not null default '',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.wholesale_chit_payments (
  id uuid primary key default gen_random_uuid(),
  chit_account_id uuid not null references public.wholesale_chit_accounts(id) on delete cascade,
  payment_month date not null,
  amount numeric(14,2) not null check (amount >= 0),
  paid boolean not null default false,
  paid_on date,
  notes text not null default '',
  created_at timestamptz not null default now(),
  unique(chit_account_id, payment_month),
  check ((paid = false) or paid_on is not null)
);

alter table public.wholesale_chit_accounts enable row level security;
alter table public.wholesale_chit_payments enable row level security;

drop policy if exists wholesale_chit_accounts_super_admin_all on public.wholesale_chit_accounts;
create policy wholesale_chit_accounts_super_admin_all on public.wholesale_chit_accounts
  for all to authenticated using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

drop policy if exists wholesale_chit_payments_super_admin_all on public.wholesale_chit_payments;
create policy wholesale_chit_payments_super_admin_all on public.wholesale_chit_payments
  for all to authenticated using ((select private.is_super_admin()))
  with check ((select private.is_super_admin()));

revoke all on public.wholesale_chit_accounts, public.wholesale_chit_payments from anon, authenticated;
grant select, insert, update, delete on public.wholesale_chit_accounts, public.wholesale_chit_payments to authenticated;
