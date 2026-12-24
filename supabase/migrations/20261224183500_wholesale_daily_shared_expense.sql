-- Daily shared bank debit: one ₹326 expense for both shops combined.
create table if not exists public.wholesale_recurring_expense_rules (
  id uuid primary key default gen_random_uuid(),
  rule_name text not null,
  amount numeric(12,2) not null check (amount > 0),
  expense_category text not null default 'other',
  start_date date not null,
  stop_date date,
  is_active boolean not null default true,
  stop_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (stop_date is null or stop_date >= start_date)
);

alter table public.wholesale_shop_operating_expenses
  add column if not exists recurring_rule_id uuid references public.wholesale_recurring_expense_rules(id);

create unique index if not exists wholesale_shop_operating_expenses_recurring_day_uidx
  on public.wholesale_shop_operating_expenses(recurring_rule_id, expense_date)
  where recurring_rule_id is not null;

alter table public.wholesale_recurring_expense_rules enable row level security;
drop policy if exists wholesale_recurring_rules_super_admin on public.wholesale_recurring_expense_rules;
create policy wholesale_recurring_rules_super_admin
  on public.wholesale_recurring_expense_rules
  for all to authenticated
  using (public.tc_is_super_admin() is true)
  with check (public.tc_is_super_admin() is true);

insert into public.wholesale_recurring_expense_rules
  (rule_name, amount, expense_category, start_date, is_active)
select 'தினசரி பொதுவான வங்கி பிடித்தம்', 326.00, 'other', date '2026-12-24', true
where not exists (
  select 1 from public.wholesale_recurring_expense_rules
  where rule_name = 'தினசரி பொதுவான வங்கி பிடித்தம்'
);

create or replace function public.wholesale_generate_daily_recurring_expenses()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r record;
  d date;
  inserted_count integer := 0;
  today_local date := (now() at time zone 'Asia/Kolkata')::date;
begin
  for r in
    select * from public.wholesale_recurring_expense_rules
    where is_active = true and start_date <= today_local
      and (stop_date is null or stop_date >= start_date)
  loop
    for d in
      select gs::date
      from generate_series(
        r.start_date::timestamp,
        least(today_local, coalesce(r.stop_date, today_local))::timestamp,
        interval '1 day'
      ) gs
    loop
      insert into public.wholesale_shop_operating_expenses
        (expense_date, shop_id, expense_category, amount, description, recurring_rule_id)
      values
        (d, 1, r.expense_category, r.amount,
         'பொதுச் செலவு — இரண்டு கடைகளுக்கும்: ' || r.rule_name,
         r.id)
      on conflict (recurring_rule_id, expense_date)
        where recurring_rule_id is not null
      do nothing;
      if found then inserted_count := inserted_count + 1; end if;
    end loop;
  end loop;
  return inserted_count;
end;
$$;

revoke all on function public.wholesale_generate_daily_recurring_expenses() from public, anon;
grant execute on function public.wholesale_generate_daily_recurring_expenses() to authenticated;

-- Keep a daily schedule in India time (00:05 IST = 18:35 UTC previous day).
create extension if not exists pg_cron with schema pg_catalog;
select cron.unschedule(jobid)
from cron.job
where jobname = 'wholesale-daily-shared-expense'
  and exists (select 1 from cron.job j2 where j2.jobid = cron.job.jobid);
select cron.schedule(
  'wholesale-daily-shared-expense',
  '35 18 * * *',
  $$select public.wholesale_generate_daily_recurring_expenses();$$
);

-- Fill the initial period immediately; the unique key prevents duplicate daily entries.
select public.wholesale_generate_daily_recurring_expenses();
