-- Keep the existing Super Admin-only access rules while evaluating auth.uid() once per statement.
-- This avoids repeated auth context lookups for every row in these SEO admin tables.

alter policy "Super admins can read SEO engine runs"
  on public.seo_engine_runs
  using (
    exists (
      select 1
      from public.user_roles ur
      where ur.user_id = (select auth.uid())
        and ur.role = 'super_admin'
    )
  );

alter policy "Super admins can manage SEO profiles"
  on public.seo_job_profiles
  using (
    exists (
      select 1
      from public.user_roles ur
      where ur.user_id = (select auth.uid())
        and ur.role = 'super_admin'
    )
  )
  with check (
    exists (
      select 1
      from public.user_roles ur
      where ur.user_id = (select auth.uid())
        and ur.role = 'super_admin'
    )
  );

alter policy "Super admins can read SEO keyword metrics"
  on public.seo_keyword_metrics
  using (
    exists (
      select 1
      from public.user_roles ur
      where ur.user_id = (select auth.uid())
        and ur.role = 'super_admin'
    )
  );
