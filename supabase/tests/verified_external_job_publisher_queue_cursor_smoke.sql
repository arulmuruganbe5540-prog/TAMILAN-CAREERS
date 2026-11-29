-- Durable external publisher queue cursor test.
-- Runs after verified_external_job_publisher_smoke.sql and its migration.
\set ON_ERROR_STOP on

update public.external_job_candidates set status = 'ignored' where status = 'verified';

insert into public.external_job_candidates(
  id,source_id,title,official_url,country,region,source_type,status,reviewed_by,reviewed_at
)
select
  ('77777777-7777-4777-8777-' || lpad(to_hex(n),12,'0'))::uuid,
  'india-source',
  'External queue boundary ' || n,
  'https://careers.example.in/queue-boundary-' || n,
  'India',
  'Chennai',
  'india_company',
  'verified',
  '11111111-1111-4111-8111-111111111111',
  '2026-11-20T10:00:00Z'::timestamptz
from generate_series(1,501) as n;

do $$
declare
  c record;
  page_count integer;
  page_last_id uuid;
  second_page_id uuid;
  advanced boolean;
begin
  select * into c from public.tc_get_external_job_publisher_cursor();
  if c.version is null or c.cursor_reviewed_at is not null or c.cursor_candidate_id is not null then
    raise exception 'External publisher cursor must begin at the start of a scan cycle';
  end if;

  select count(*) into page_count
  from public.tc_get_external_job_candidate_queue_page(null,null,500);
  select q.id into page_last_id
  from public.tc_get_external_job_candidate_queue_page(null,null,500) q
  order by q.id desc limit 1;
  if page_count <> 500 then
    raise exception 'Expected 500 external candidates on page one; found %', page_count;
  end if;
  if page_last_id <> '77777777-7777-4777-8777-0000000001f4'::uuid then
    raise exception 'External first page ended at %, expected candidate 500', page_last_id;
  end if;

  advanced := public.tc_advance_external_job_publisher_cursor(
    c.version, '2026-11-20T10:00:00Z'::timestamptz, page_last_id, false
  );
  if not advanced then raise exception 'External publisher cursor first advance failed'; end if;

  select count(*) into page_count
  from public.tc_get_external_job_candidate_queue_page(
    '2026-11-20T10:00:00Z'::timestamptz, page_last_id, 500
  );
  select q.id into second_page_id
  from public.tc_get_external_job_candidate_queue_page(
    '2026-11-20T10:00:00Z'::timestamptz, page_last_id, 500
  ) q
  order by q.id asc limit 1;
  if page_count <> 1 then
    raise exception 'Expected one external candidate on page two; found %', page_count;
  end if;
  if second_page_id <> '77777777-7777-4777-8777-0000000001f5'::uuid then
    raise exception 'External second page returned %, expected candidate 501', second_page_id;
  end if;

  if public.tc_advance_external_job_publisher_cursor(
    c.version, '2026-11-21T10:00:00Z'::timestamptz,
    '77777777-7777-4777-8777-0000000001f5'::uuid, false
  ) then
    raise exception 'Stale external cursor version must be rejected';
  end if;

  select * into c from public.tc_get_external_job_publisher_cursor();
  if not public.tc_advance_external_job_publisher_cursor(c.version,null,null,true) then
    raise exception 'External publisher scan-cycle reset failed';
  end if;
  select * into c from public.tc_get_external_job_publisher_cursor();
  if c.cursor_reviewed_at is not null or c.cursor_candidate_id is not null then
    raise exception 'External publisher reset did not clear cursor state';
  end if;
end $$;

do $$
begin
  if has_function_privilege('anon','public.tc_get_external_job_publisher_cursor()','EXECUTE')
     or has_function_privilege('authenticated','public.tc_get_external_job_candidate_queue_page(timestamptz,uuid,integer)','EXECUTE')
     or has_function_privilege('anon','public.tc_advance_external_job_publisher_cursor(bigint,timestamptz,uuid,boolean)','EXECUTE') then
    raise exception 'Untrusted roles can execute external publisher cursor RPCs';
  end if;
  if not has_function_privilege('service_role','public.tc_get_external_job_publisher_cursor()','EXECUTE')
     or not has_function_privilege('service_role','public.tc_get_external_job_candidate_queue_page(timestamptz,uuid,integer)','EXECUTE')
     or not has_function_privilege('service_role','public.tc_advance_external_job_publisher_cursor(bigint,timestamptz,uuid,boolean)','EXECUTE') then
    raise exception 'Service role is missing external publisher cursor RPC access';
  end if;
end $$;
