-- Disposable PostgreSQL privilege regression test; never run against production.
\set ON_ERROR_STOP on
do $$
declare
  col text;
  profile_columns text[] := array[
    'company_name','description','website_url','industry','company_size','updated_at'
  ];
  all_columns text[] := array[
    'id','owner_user_id','company_name','company_slug','description',
    'website_url','logo_path','industry','company_size','registration_number',
    'verification_status','created_at','updated_at',
    'private_jobs_verification_status','international_jobs_verification_status'
  ];
begin
  if has_table_privilege('anon','public.companies','INSERT')
     or has_table_privilege('anon','public.companies','UPDATE')
     or has_table_privilege('authenticated','public.companies','INSERT')
     or has_table_privilege('authenticated','public.companies','UPDATE') then
    raise exception 'Broad table-level INSERT/UPDATE privilege remains';
  end if;

  foreach col in array all_columns loop
    if has_column_privilege('anon','public.companies',col,'INSERT')
       or has_column_privilege('anon','public.companies',col,'UPDATE') then
      raise exception 'Anonymous column write privilege remains: %', col;
    end if;
    if has_column_privilege('authenticated','public.companies',col,'INSERT') then
      raise exception 'Authenticated INSERT privilege remains on column: %', col;
    end if;
    if has_column_privilege('authenticated','public.companies',col,'UPDATE')
       is distinct from (col = any(profile_columns)) then
      raise exception 'Authenticated UPDATE privilege mismatch on column: %', col;
    end if;
  end loop;

  if not has_table_privilege('anon','public.companies','SELECT')
     or not has_table_privilege('authenticated','public.companies','SELECT') then
    raise exception 'Existing read access was unexpectedly changed';
  end if;
end $$;

select 'company table privilege regression test: PASS' as result;
