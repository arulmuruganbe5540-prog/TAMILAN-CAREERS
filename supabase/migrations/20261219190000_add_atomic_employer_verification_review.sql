create or replace function public.review_employer_verification_request(
  p_request_id uuid,
  p_status text,
  p_notes text default null
)
returns public.employer_verification_requests
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_request public.employer_verification_requests;
begin
  if (select auth.uid()) is null or not public.tc_is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if p_status is null or p_status not in ('under_review', 'more_information', 'verified', 'rejected') then
    raise exception 'Invalid verification status' using errcode = '22023';
  end if;
  update public.employer_verification_requests
     set status = p_status,
         reviewer_id = (select auth.uid()),
         reviewer_notes = nullif(left(trim(coalesce(p_notes, '')), 1000), '')
   where id = p_request_id
   returning * into v_request;
  if not found then
    raise exception 'Verification request not found or not accessible' using errcode = 'P0002';
  end if;
  if p_status in ('verified', 'rejected') then
    update public.employers set verification_status = p_status where id = v_request.employer_id;
  end if;
  return v_request;
end;
$$;
revoke execute on function public.review_employer_verification_request(uuid, text, text) from public, anon;
grant execute on function public.review_employer_verification_request(uuid, text, text) to authenticated;
