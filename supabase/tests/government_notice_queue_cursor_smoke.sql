\set ON_ERROR_STOP on
-- This smoke test runs after the Government publisher fixture and both publisher migrations.
-- Use 501 rows with the same verified_at to prove the 500-row keyset boundary
-- remains stable when the final UUID sort key is required.
insert into public.government_notice_reviews(
  id,source_id,title,official_url,category,status,verified_by,verified_at,ai_extraction_status
)
select
  ('33333333-3333-4333-8333-' || lpad(to_hex(n), 12, '0'))::uuid,
  'central-demo',
  'Queue boundary test ' || n,
  'https://recruitment.gov.in/queue-boundary-' || n,
  'recruitment',
  'pending',
  '11111111-1111-4111-8111-111111111111',
  '2026-11-20T10:00:00Z'::timestamptz,
  'completed'
from generate_series(1, 501) as n;

do $$
declare
  c record;
  advanced boolean;
  page_count integer;
  page_last_id uuid;
  second_page_id uuid;
begin
  select * into c from public.tc_get_government_notice_publisher_cursor();
  if c.version is null or c.cursor_verified_at is not null or c.cursor_review_id is not null then
    raise exception 'New Government publisher cursor must begin at the start of a scan cycle';
  end if;

  select count(*) into page_count
  from public.tc_get_government_notice_queue_page(null,null,500);
  select q.id into page_last_id
  from public.tc_get_government_notice_queue_page(null,null,500) q
  order by q.id desc
  limit 1;
  if page_count <> 500 then
    raise exception 'Expected exactly 500 rows on the first keyset page; found %', page_count;
  end if;
  if page_last_id <> '33333333-3333-4333-8333-0000000001f4'::uuid then
    raise exception 'First page ended at %, expected deterministic row 500', page_last_id;
  end if;

  advanced := public.tc_advance_government_notice_publisher_cursor(
    c.version,
    '2026-11-20T10:00:00Z'::timestamptz,
    page_last_id,
    false
  );
  if not advanced then raise exception 'Expected initial cursor advance to succeed'; end if;

  select count(*) into page_count
  from public.tc_get_government_notice_queue_page(
    '2026-11-20T10:00:00Z'::timestamptz,
    page_last_id,
    500
  );
  select q.id into second_page_id
  from public.tc_get_government_notice_queue_page(
    '2026-11-20T10:00:00Z'::timestamptz,
    page_last_id,
    500
  ) q
  order by q.id asc
  limit 1;
  if page_count <> 1 then
    raise exception 'Expected exactly one row on the second keyset page; found %', page_count;
  end if;
  if second_page_id <> '33333333-3333-4333-8333-0000000001f5'::uuid then
    raise exception 'Second page returned %, expected deterministic row 501', second_page_id;
  end if;

  if public.tc_advance_government_notice_publisher_cursor(
    c.version,
    '2026-11-21T10:00:00Z'::timestamptz,
    '33333333-3333-4333-8333-0000000001f5'::uuid,
    false
  ) then
    raise exception 'Stale cursor version must not overwrite a newer cursor';
  end if;

  select * into c from public.tc_get_government_notice_publisher_cursor();
  if not public.tc_advance_government_notice_publisher_cursor(c.version, null, null, true) then
    raise exception 'Expected scan-cycle reset to succeed';
  end if;

  select * into c from public.tc_get_government_notice_publisher_cursor();
  if c.cursor_verified_at is not null or c.cursor_review_id is not null then
    raise exception 'Scan-cycle reset did not clear the cursor';
  end if;
end $$;

do $$
begin
  if has_function_privilege('anon', 'public.tc_get_government_notice_publisher_cursor()', 'EXECUTE')
     or has_function_privilege('authenticated', 'public.tc_get_government_notice_queue_page(timestamptz,uuid,integer)', 'EXECUTE')
     or has_function_privilege('anon', 'public.tc_advance_government_notice_publisher_cursor(bigint,timestamptz,uuid,boolean)', 'EXECUTE') then
    raise exception 'Untrusted roles can execute Government queue cursor RPCs';
  end if;
  if not has_function_privilege('service_role', 'public.tc_get_government_notice_publisher_cursor()', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.tc_get_government_notice_queue_page(timestamptz,uuid,integer)', 'EXECUTE')
     or not has_function_privilege('service_role', 'public.tc_advance_government_notice_publisher_cursor(bigint,timestamptz,uuid,boolean)', 'EXECUTE') then
    raise exception 'Service role is missing Government queue cursor RPC access';
  end if;
end $$;
