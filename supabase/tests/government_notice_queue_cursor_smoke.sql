\set ON_ERROR_STOP on
-- This smoke test runs after the Government publisher fixture and both publisher migrations.
do $$
declare
  c record;
  advanced boolean;
  page_count integer;
begin
  select * into c from public.tc_get_government_notice_publisher_cursor();
  if c.version is null or c.cursor_verified_at is not null or c.cursor_review_id is not null then
    raise exception 'New Government publisher cursor must begin at the start of a scan cycle';
  end if;

  advanced := public.tc_advance_government_notice_publisher_cursor(
    c.version, '2026-11-20T10:00:00Z'::timestamptz,
    '00000000-0000-4000-8000-000000000001'::uuid, false
  );
  if not advanced then raise exception 'Expected initial cursor advance to succeed'; end if;

  select count(*) into page_count
  from public.tc_get_government_notice_queue_page(
    '2026-11-20T10:00:00Z'::timestamptz,
    '00000000-0000-4000-8000-000000000001'::uuid,
    500
  );
  if page_count < 0 then raise exception 'Queue page count cannot be negative'; end if;

  if public.tc_advance_government_notice_publisher_cursor(
    c.version, '2026-11-21T10:00:00Z'::timestamptz,
    '00000000-0000-4000-8000-000000000002'::uuid, false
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
