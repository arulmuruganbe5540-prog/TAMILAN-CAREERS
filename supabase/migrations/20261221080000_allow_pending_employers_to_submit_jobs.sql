-- Allow an authenticated employer with a pending verification review to submit
-- jobs into the moderation queue. Unverified employers can never publish directly.
drop policy if exists jobs_employer_insert on public.jobs;
create policy jobs_employer_insert
on public.jobs
for insert
to authenticated
with check (
  created_by = (select auth.uid())
  and (
    tc_can_manage_job(category)
    or exists (
      select 1
      from public.employers e
      where e.id = jobs.employer_id
        and e.owner_id = (select auth.uid())
        and (
          (e.verification_status = 'verified' and status in ('draft','pending'))
          or (e.verification_status = 'pending' and status = 'pending')
        )
    )
  )
);
