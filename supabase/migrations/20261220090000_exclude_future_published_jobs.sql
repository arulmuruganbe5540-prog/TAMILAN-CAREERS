-- Keep the public visibility window aligned with the frontend active() check.
-- This migration is intentionally separate from the already-applied policy migration.
drop policy if exists jobs_public_read on public.jobs;

create policy jobs_public_read
on public.jobs
for select
to anon, authenticated
using (
  (
    status = 'published'
    and category = 'government'
    and coalesce(published_at, created_at) >= now() - interval '10 days'
    and coalesce(published_at, created_at) <= now()
    and (application_end is null or application_end >= current_date)
  )
  or tc_can_manage_job(category)
  or exists (
    select 1
    from public.employers e
    where e.id = jobs.employer_id
      and e.owner_id = (select auth.uid())
  )
);
