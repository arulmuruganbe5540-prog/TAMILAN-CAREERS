# Phase 2 — Supabase Security and RLS Preliminary Audit

Date: 2026-12-02
Project: `TamilanCareers` (`qkmljuuusfjowexvybvy`)
Scope: Read-only metadata, policy, advisor, and selected function-definition review.

## Verified results

- The public schema contains 95 tables; all 95 report RLS enabled.
- There are 192 policies on public-schema tables.
- No public-schema UPDATE policy was found without a `WITH CHECK` expression.
- No public-schema RLS policy was found using `user_metadata` for authorization.
- The only public/anon write policy found is `page_analytics` INSERT. Its check constrains page paths, disallows query strings and sensitive-looking path terms, limits path length, and screens referrer host text.
- Public read policies for Government / Private / International jobs are distinct. Government published, unexpired records are visible to anon; the read-only anon-role check returned 102 such Government rows. Private and International returned 0 currently visible published rows.
- Private and International company-backed job visibility is conditioned on the matching market-specific company verification helper.
- Two RLS-enabled tables in the private schema have no policies: `edge_function_rate_limits` and `tamilan_ai_job_context_rate_limits`. These appear to be internal rate-limit stores; no policy was added.
- Supabase Security Advisor reports 31 `SECURITY DEFINER` functions callable by `authenticated`, and none of those 31 is callable by `anon` according to the database privilege check. The warning is not automatically proof of a vulnerability: the functions are intended RPCs and need per-function authorization review.
- Spot checks of sensitive RPCs found explicit controls: Super Admin role and MFA checks on publish/review functions; candidate ownership checks on withdrawal; verified company membership checks on employer job/application actions; invited-email and current-user matching on company invitation acceptance.
- `private.is_super_admin()` checks the caller's `auth.uid()` against `public.user_roles` for `super_admin`; `private.require_super_admin_mfa()` additionally requires JWT AAL2.
- The Advisor also reports leaked-password protection should be enabled. This setting was not changed.
- Performance Advisor findings include 2 unindexed foreign keys, 3 auth/RLS init-plan warnings, 107 unused-index notices, and 44 multiple-permissive-policy notices. These are review candidates, not automatic instructions to add/drop indexes or rewrite policies.

## Important Super Admin MFA gap found

- The current Super Admin login page checks the signed-in user and `super_admin` role, but does not perform a TOTP challenge itself.
- The main dashboard checks AAL2 only when a verified TOTP factor already exists. If no verified factor exists, the dashboard does not require MFA before opening.
- Several admin pages (including Government, Indian Private, and International job management, source directory, and notifications) check the Super Admin role but do not perform an AAL2 check in the page code.
- Those pages contain direct table writes. A read-only policy inventory found **45 public-schema write policies across 39 tables** whose expression includes a Super Admin authorization branch but no AAL2 condition. For example, the `government_jobs`, `private_jobs`, and `international_jobs` admin `ALL` policies check the Super Admin role but not JWT AAL. Therefore a Super Admin session at AAL1 may be able to perform direct table writes even though sensitive RPCs that call `private.require_super_admin_mfa()` are protected.
- This is a genuine end-to-end MFA enforcement gap. The UI checks alone are insufficient; the database write policies and login challenge flow need to be aligned. No change has been applied because it affects production authorization and requires a reviewed migration plus explicit approval.

## Items requiring further verification

1. Complete a line-by-line review of all 31 authenticated-callable SECURITY DEFINER RPCs, including exact ownership/role checks and input validation.
2. Confirm the actual Data API exposed-schema list in Supabase Dashboard. The database session did not expose the PostgREST schema configuration value; do not assume the `private` schema is or is not exposed from that alone.
3. Review the two rate-limit tables' grants and their owning Edge Function usage; preserve deny-by-default access.
4. Verify Auth leaked-password protection availability and enablement in project settings, considering the current Free plan.
5. Perform controlled Auth/RLS tests with dedicated test identities or a safe staging project. Do not use real candidate or employer data as test fixtures.
6. Review multiple permissive policies by table and command before changing any; permissive policies combine with OR semantics.

## Safety

This was a read-only audit. No schema, policy, grant, function, Auth setting, job, or user data was changed. No secrets or credential values were retrieved.
