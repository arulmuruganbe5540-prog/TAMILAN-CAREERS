-- Durable keyset cursor for the verified Government publication queue.
-- Development branch only; do not apply to production without explicit approval.
create schema if not exists private;

create table if not exists private.government_notice_publisher_state (
  id smallint primary key default 1 check (id = 1),
  cursor_verified_at timestamptz,
  cursor_review_id uuid,
  version bigint not null default 0,
  updated_at timestamptz not null default now(),
  check ((cursor_verified_at is null) = (cursor_review_id is null))
);

alter table private.government_notice_publisher_state enable row level security;
revoke all on private.government_notice_publisher_state from public, anon, authenticated;
grant usage on schema private to service_role;
grant select, update on private.government_notice_publisher_state to service_role;
insert into private.government_notice_publisher_state(id)
values (1)
on conflict (id) do nothing;

create index if not exists government_notice_reviews_verified_queue_cursor_idx
  on public.government_notice_reviews (verified_at asc, id asc)
  where status = 'pending' and verified_by is not null and verified_at is not null;

create or replace function public.tc_get_government_notice_publisher_cursor()
returns table(cursor_verified_at timestamptz, cursor_review_id uuid, version bigint)
language sql
security invoker
set search_path = ''
as $function$
  select s.cursor_verified_at, s.cursor_review_id, s.version
  from private.government_notice_publisher_state s
  where s.id = 1;
$function$;

create or replace function public.tc_get_government_notice_queue_page(
  p_after_verified_at timestamptz default null,
  p_after_review_id uuid default null,
  p_page_size integer default 500
)
returns setof public.government_notice_reviews
language sql
security invoker
set search_path = ''
stable
as $function$
  select r.*
  from public.government_notice_reviews r
  where r.status = 'pending'
    and r.verified_by is not null
    and r.verified_at is not null
    and (
      (p_after_verified_at is null and p_after_review_id is null)
      or (r.verified_at, r.id) > (p_after_verified_at, p_after_review_id)
    )
  order by r.verified_at asc, r.id asc
  limit greatest(1, least(coalesce(p_page_size, 500), 500));
$function$;

create or replace function public.tc_advance_government_notice_publisher_cursor(
  p_expected_version bigint,
  p_cursor_verified_at timestamptz,
  p_cursor_review_id uuid,
  p_reset boolean default false
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $function$
declare changed integer;
begin
  if not coalesce(p_reset, false)
     and (p_cursor_verified_at is null or p_cursor_review_id is null) then
    raise exception 'Both cursor values are required unless resetting the scan cycle';
  end if;

  update private.government_notice_publisher_state
  set cursor_verified_at = case when p_reset then null else p_cursor_verified_at end,
      cursor_review_id = case when p_reset then null else p_cursor_review_id end,
      version = version + 1,
      updated_at = now()
  where id = 1 and version = p_expected_version;
  get diagnostics changed = row_count;
  return changed = 1;
end;
$function$;

revoke all on function public.tc_get_government_notice_publisher_cursor() from public, anon, authenticated;
revoke all on function public.tc_get_government_notice_queue_page(timestamptz, uuid, integer) from public, anon, authenticated;
revoke all on function public.tc_advance_government_notice_publisher_cursor(bigint, timestamptz, uuid, boolean) from public, anon, authenticated;
grant execute on function public.tc_get_government_notice_publisher_cursor() to service_role;
grant execute on function public.tc_get_government_notice_queue_page(timestamptz, uuid, integer) to service_role;
grant execute on function public.tc_advance_government_notice_publisher_cursor(bigint, timestamptz, uuid, boolean) to service_role;
