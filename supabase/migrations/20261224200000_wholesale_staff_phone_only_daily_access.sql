create or replace function public.wholesale_staff_phone_login(p_phone text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff public.wholesale_staff%rowtype;
  v_date date := (now() at time zone 'Asia/Kolkata')::date;
  v_entry public.wholesale_daily_entries%rowtype;
begin
  if p_phone is null or p_phone !~ '^\\+91[6-9][0-9]{9}$' then
    return jsonb_build_object('ok', false, 'message', 'தொலைபேசி எண் சரியில்லை.');
  end if;
  select * into v_staff from public.wholesale_staff
  where phone = p_phone and is_active = true;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'இந்த எண்ணுக்கு அனுமதி இல்லை. Super Admin-ஐ தொடர்பு கொள்ளவும்.');
  end if;
  select * into v_entry from public.wholesale_daily_entries
  where entry_date = v_date and shop_id = v_staff.shop_id and staff_phone = v_staff.phone
  order by created_at desc limit 1;
  return jsonb_build_object('ok', true, 'phone', v_staff.phone, 'shop_id', v_staff.shop_id,
    'display_name', v_staff.display_name, 'entry_date', v_date,
    'income', coalesce(v_entry.income, 0), 'expense', coalesce(v_entry.expense, 0));
end;
$$;

create or replace function public.wholesale_staff_save_daily_entry(p_phone text, p_income numeric, p_expense numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_staff public.wholesale_staff%rowtype;
  v_date date := (now() at time zone 'Asia/Kolkata')::date;
  v_id uuid;
begin
  if p_phone is null or p_phone !~ '^\\+91[6-9][0-9]{9}$' then
    return jsonb_build_object('ok', false, 'message', 'தொலைபேசி எண் சரியில்லை.');
  end if;
  if p_income is null or p_income < 0 or p_expense is null or p_expense < 0 then
    return jsonb_build_object('ok', false, 'message', 'வருமானம் மற்றும் செலவு தொகையைச் சரிபார்க்கவும்.');
  end if;
  select * into v_staff from public.wholesale_staff
  where phone = p_phone and is_active = true;
  if not found then
    return jsonb_build_object('ok', false, 'message', 'இந்த எண்ணுக்கு அனுமதி இல்லை.');
  end if;
  select id into v_id from public.wholesale_daily_entries
  where entry_date = v_date and shop_id = v_staff.shop_id and staff_phone = v_staff.phone
  order by created_at desc limit 1;
  if v_id is null then
    insert into public.wholesale_daily_entries(entry_date, shop_id, staff_phone, income, expense)
    values (v_date, v_staff.shop_id, v_staff.phone, p_income, p_expense);
  else
    update public.wholesale_daily_entries
    set income = p_income, expense = p_expense, updated_at = now()
    where id = v_id;
  end if;
  return jsonb_build_object('ok', true, 'message', 'இன்றைய வருமானம் மற்றும் செலவு சேமிக்கப்பட்டது.');
end;
$$;

revoke all on function public.wholesale_staff_phone_login(text) from public, authenticated;
revoke all on function public.wholesale_staff_save_daily_entry(text, numeric, numeric) from public, authenticated;
grant execute on function public.wholesale_staff_phone_login(text) to anon;
grant execute on function public.wholesale_staff_save_daily_entry(text, numeric, numeric) to anon;