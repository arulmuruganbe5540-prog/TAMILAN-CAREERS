# Velai Vaasal integration preview — current status

Updated: 16 December 2026  
Target: TAMILAN CAREERS  
Working branch: `feature/velai-vasal-demo-integration`  
Production branch: `main` (unchanged)

## Implemented in the preview branch

- Added a noindex preview copy of the uploaded Velai Vaasal HTML; the source upload and production homepage are untouched.
- Replaced the demo's fabricated job seed dataset with a read-only adapter for the existing `public.government_jobs` table.
- Reads only rows with `status = 'published'`; the existing `government_jobs_public_read` RLS policy also excludes expired jobs and remains authoritative.
- Maps real job titles, department/recruitment authority, vacancies, qualification tags, dates, age limit, fee, selection process, official notice and application URLs into the existing demo card/detail view model.
- The public homepage and navigation show Government Jobs only; Private and International routes are gated to a Super Admin session.
- Government-job apply action opens the stored official application or notice URL, and does not claim an application was submitted on TAMILAN CAREERS.
- Seeker and employer login/registration forms now hand off to the existing secure TAMILAN CAREERS Auth pages instead of creating browser-memory accounts; demo Admin/Super Admin password login remains disabled.
- Added a brief loading-state banner while the live job feed is fetched.
- Removed fabricated seed jobs and disabled the random/mock Auto Post pipeline in this preview.
- Removed hard-coded demo passwords and kept the preview marked `noindex,nofollow`.

## Existing backend reused

- Supabase project: `qkmljuuusfjowexvybvy`
- Existing Government Jobs table and its public-read RLS policy.
- Existing official notice sources, scanning, review and ingestion functions remain untouched; the preview does not create a second scanner.

## Validation

- Reconstructed the modified preview source from the uploaded HTML and ran `node --check` on the inline application JavaScript: PASS.
- Ran a mocked Supabase adapter smoke test for row mapping, vacancy count, qualification tags and official apply URL: PASS.
- Confirmed the two currently published Government Jobs rows are returned by the existing database and have official-source links.
- Confirmed the public-read policy limits reads to published, non-expired jobs.
- Production database writes: none.
- Production branch merges/deployments: none.
- GitHub Actions preview validation: PASS (run 49851696358). It extracts the inline JavaScript, checks it with Node.js 20, and verifies that fabricated job generation and demo passwords are absent.

## Remaining work before production

1. Replace the demo seeker/employer login and registration handlers with existing TAMILAN CAREERS Supabase Auth routes.
2. Connect saved jobs and applications to existing user-owned tables and verify RLS.
3. Connect Employer posting, company verification and Admin review to existing Edge Functions and role/MFA checks.
4. Connect Super Admin settings to existing protected operations; no browser-only privilege checks.
5. Connect the UI's Auto Post controls to the existing official-source scanner/review pipeline, with no fabricated content and no unverified auto-publishing.
6. Verify mobile/desktop visual parity, route behaviour, SEO/canonical metadata, sitemap, and regression checks.
7. Only after owner review and approval, prepare a production merge/deployment.

## Preview URL

`https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/blob/feature/velai-vasal-demo-integration/preview/velai-vasal-demo-reference.html`

This is a source preview on a feature branch, not a live production deployment.
