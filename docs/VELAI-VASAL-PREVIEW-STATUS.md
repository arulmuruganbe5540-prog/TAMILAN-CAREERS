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

The initial checklist above has been superseded by the later implementation checkpoints below. Current remaining gates are:

1. Complete authenticated seeker and employer end-to-end tests using dedicated test accounts; no test accounts have been created.
2. Perform full visual parity review on real mobile and desktop browsers using a separate hosted preview.
3. Review the official-source scanner/review controls and verify SEO/canonical/sitemap behaviour against the production site without changing it.
4. Obtain owner approval before any merge to `main` or production deployment.

The hosted preview provider is not yet connected. Continue feature-branch engineering and automated checks independently; do not treat a GitHub source link as a live interactive preview.

## Preview URL

`https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/blob/feature/velai-vasal-demo-integration/preview/velai-vasal-demo-reference.html`

This is a source preview on a feature branch, not a live production deployment.


## Seeker persistence integration — 16 December 2026

- Reused the existing Supabase Auth session (persistent browser session) and the existing `user_roles`, `profiles`, and `job_seeker_profiles` records.
- The seeker portal restores the signed-in user's name, email, phone, qualification, and city from the authenticated profile tables; it does not create a browser-only demo account.
- Saved Jobs now reads, inserts, and deletes rows in `candidate_saved_jobs`, always scoped to the authenticated `user_id`. The existing RLS policy is the authorization boundary.
- The job feed now assigns stable page-local IDs while retaining each database UUID separately as `dbId`; saved jobs and applications use the real UUID rather than a truncated UUID-derived number.
- Government application history now reads from `government_job_applications` for the signed-in `candidate_id`.
- Opening the official application URL does **not** create an application record. A separate “I have applied” confirmation is shown; only after the user confirms actual submission on the official government portal does the preview insert an `applied` record (with no resume required by the existing policy). A duplicate check is performed before insert.
- The seeker authentication page permits a narrowly allowlisted return to this preview route after login/registration.
- No database schema, production data, RLS policy, or production deployment was changed by this work.

### Remaining QA / integration

- Validate the complete login → saved job → refresh → unsave flow in a browser on the same origin as the auth pages.
- Validate official portal outbound navigation and explicit application confirmation against a signed-in test account.
- Complete employer verification/posting, Admin/Super Admin MFA-protected review, and official-source scan/review wiring.
- Provide a separate hosted preview environment without changing the production GitHub Pages source.


## Employer and privileged-route isolation — 16 December 2026

- The preview no longer renders the demo's in-memory Employer dashboard; it hands off to the existing TAMILAN CAREERS `company-job-portal.html`.
- Employer sign-in and registration links now resolve from the preview directory to the existing root-level `employer-auth.html`.
- The demo Super Admin route now hands off to the existing `super-admin-login.html`; the demo's local admin/super-admin screens are not exposed.
- Generic demo Admin route is closed in the preview rather than showing browser-only permissions or fabricated administrative state.
- This keeps company verification, job drafts, company members, Admin review, and Super Admin MFA within the already protected TAMILAN CAREERS portals.


## Latest validation result — commit `83904513ce523b25099c31a8402178251d841fa0`

- Velai Vaasal preview validation: PASS — [run 49853445459](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49853445459).
- Website regression checks: PASS — [run 49853458793](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49853458793).
- Website mobile browser smoke checks: PASS — [run 49853458954](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49853458954).
- These automated checks do not replace authenticated end-to-end tests against a real seeker account. No test user credentials or production records were created or modified.


## Employer verification Admin UI repair — 16 December 2026

- The existing Admin Company Verification page already had a secure document-listing handler which creates five-minute signed Storage URLs.
- Its request-row renderer did not include the matching `data-documents` button, so Super Admins could not invoke the handler from the UI.
- Added a per-request “View securely uploaded files” control and an accessible results area. The existing Storage RLS policy limits reads to Super Admins; the review RPC independently calls `private.require_super_admin_mfa()`.
- Expanded the feature-branch validation workflow to syntax-check both the Velai Vaasal preview and the Admin Company Verification page, and to assert the signed-document and MFA integration markers.
- No company documents, verification requests, user roles, database policies, or production records were modified.


## Employer and Admin integration validation — 16 December 2026

- Reused the existing Employer Auth flow (`employer-auth.html`) and role-registration RPC (`register_portal_role('company_member')`); no duplicate employer account system was introduced.
- Reused the existing Company Portal (`company-job-portal.html`) with RLS-scoped company membership, market-specific verification RPCs, private-job draft review submission, and international-job submission.
- Confirmed company verification submission is constrained by server-side checks for market, registration country, legal entity details, official contact and recruitment authorization. Job posting review is gated by verified company status and active owner/HR/recruiter membership.
- Repaired the Super Admin Company Verification page: the secure Storage document-list handler existed but its UI action was missing. Each verification request now exposes a button to list the request's files and create short-lived signed URLs. Storage RLS restricts document reads to Super Admin; the verification review RPC separately enforces Super Admin MFA/AAL2.
- Expanded the feature validation workflow to syntax-check the preview, Employer Portal, Employer Auth, and Super Admin Company Verification scripts, and assert key backend/RLS/MFA integration markers.
- Latest Employer/Admin integration validation: PASS — run 49854605484. Website regression: PASS — run 49854624069. Mobile browser smoke run 49854624096 is still in progress at the time of this update.
- No Supabase schema, RLS policy, Edge Function, company record, verification request, uploaded document, or production data was changed. All implementation changes remain in the feature branch.


## Latest engineering checkpoint — 16 December 2026, 22:40 IST

Branch head: `f71d1c23a3cd4b6eb88d93d9364d78704a510376`  
Draft PR: [#115](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/pull/115)

### Completed and verified in the feature branch
- Seeker Auth handoff, profile identity, saved jobs and explicit application-history integration are implemented.
- Employer Auth, company membership, market verification, private-job draft review and international-job submission reuse the existing backend.
- Super Admin company verification evidence now has a visible action that opens uploaded documents using short-lived signed URLs; the review RPC retains MFA/AAL2 enforcement.
- Employer Portal query errors are displayed instead of being presented as an empty submissions list.
- The preview keeps fake jobs and random Auto Post generation disabled; public navigation remains Government Jobs only.
- Employer/Admin integration validation: PASS — [run 49854780535](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49854780535).
- Website regression checks: PASS — [run 49854734633](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49854734633).
- Mobile browser smoke checks: PASS — [run 49854734603](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49854734603).

### Still required before production approval
1. Authenticated end-to-end testing for seeker and employer flows using dedicated test accounts; none were created and no real user records were changed.
2. Visual review of the preview on actual mobile and desktop browsers; automated smoke checks do not establish full visual parity.
3. A separate hosted preview URL. The GitHub file link above is source code, not an interactive hosted preview.
4. Final review of official-source scanner/review controls and SEO/canonical/sitemap regression before production.
5. Owner approval before any merge to `main` or production deployment.

### Production safety confirmation
- PR #115 remains open, Draft, unmerged and mergeable.
- `main` and the live GitHub Pages deployment were not changed.
- No Supabase schema, RLS, Edge Function, production row, or company verification record was modified.


## Latest engineering checkpoint — 16 December 2026, 23:05 IST

Branch head: `9f754ff349bf264e002205a427ca01c3e0ed3937`  
Draft PR: [#115](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/pull/115)

### Additional fix and validation
- Fixed a Storage upload compatibility issue: JPEG uploads are now named with the `.jpg` extension based on the validated MIME type. This matches the existing Storage RLS filename allowlist, which accepts `jpg`, `png`, `webp`, and `pdf`; it previously rejected valid `.jpeg` filenames.
- Added Node contract tests for published-only government jobs, candidate-owned Saved Jobs, candidate-owned application history with explicit confirmation, Employer/Super Admin private evidence path consistency, short-lived signed URLs, and the fixed JPEG extension mapping.
- Employer/Admin integration and backend contract tests: PASS — [run 49856739223](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49856739223).
- Website regression checks: run [49856739453](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49856739453) completed successfully.
- Mobile browser smoke checks: [run 49856739237](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49856739237) was still running at this checkpoint.
- Supabase Storage RLS and candidate/application RLS were inspected read-only; no policy or production data changes were made.

### Remaining gates
- Authenticated seeker/employer end-to-end tests still require a dedicated test account; none was created.
- Full visual review and an interactive hosted preview remain outstanding.
- PR #115 remains Draft and unmerged. Production `main`, GitHub Pages, and Supabase production records remain unchanged.


### Final CI result for this checkpoint
- Mobile browser smoke checks completed successfully: [run 49856739237](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49856739237).
- The JPEG extension compatibility fix passed the Employer/Admin integration contract workflow: [run 49856739223](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49856739223).
- Website regression checks passed: [run 49856739453](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49856739453).


## Hosted interactive preview — deployment preparation

- The preview HTML is self-contained for layout and styling; its only runtime CDN dependencies are Supabase JS and Google Fonts. Backend calls use the existing Supabase publishable key and authenticated/RLS-scoped flows.
- Internal navigation from the `preview/` folder points to the existing root-level seeker, employer, and Super Admin login pages; these paths are valid when served from the repository root.
- A public preview must be deployed separately from GitHub Pages production. Do not switch the repository's GitHub Pages source or publish the feature branch to the production custom domain.
- Vercel is the selected isolated preview-hosting route because a separate Vercel project can deploy this repository/branch without altering the current GitHub Pages configuration.
- The Vercel connection is not yet authorized in ChatGPT. Deployment cannot be completed until the owner connects the Vercel app and selects/authorizes the intended repository/project. No Vercel project, DNS, deployment, or production hosting settings have been changed.
- After connection: create a separate preview project, deploy only `feature/velai-vasal-demo-integration`, verify the generated preview URL, confirm `noindex,nofollow`, and run mobile/desktop visual checks before sharing the URL.


## HTML document metadata repair — 16 December 2026

- Moved the preview page title, description, and Google Fonts preconnect/stylesheet links into the document `head`; they had been placed after the opening `body` tag.
- Removed non-standard Claude-specific metadata from the rendered document.
- Kept `noindex,nofollow` so this isolated preview source is not intended for search indexing.
- Added a Node contract test that guards metadata placement and the noindex directive.
- This is a preview-branch-only markup correction; no production page, SEO metadata, domain, or deployment was changed.


## Public government-only presentation and job-detail layout — 16 December 2026

- Removed Private and International job choices from the public preview hero search, category tiles, and public-facing introduction; public search now explicitly filters to published Government Jobs only.
- Kept Private and International management routes out of public navigation; their content is not exposed from the homepage.
- Replaced the public job-detail facts table with responsive definition-list rows, stacking labels and values on narrow mobile screens. Admin and employer management tables remain internal management UI.
- Added automated contracts for the government-only public search/category presentation and table-free public job-detail layout.
- These changes are confined to the isolated preview feature branch. No production site, main branch, Supabase data, DNS, or live hosting configuration was changed.


- Removed Admin and Super Admin entry points from the public header and notice ribbon; protected administration remains reachable through the existing dedicated login route rather than public demo navigation.
- Added a regression contract to prevent administrative links from reappearing in public navigation.


## Privacy and advertising cleanup — 16 December 2026

- Removed all visible AdSense placeholder slots from the public preview; no AdSense script, publisher ID, or ad-network integration is included in this preview.
- Updated fallback job-detail wording so it no longer refers to the removed facts table.
- Replaced the duplicate seeker registration form in the preview with a secure handoff to the existing root-level `job-seeker-auth.html` page. The preview no longer asks visitors to type personal data into a form that immediately redirects without submitting those values.
- Added contract tests for the no-ad preview and the secure registration handoff.
- All changes remain in the unmerged feature branch; production pages, AdSense account settings, Supabase records, and domain settings were not changed.


- Removed the obsolete AdSense Publisher ID and advertising controls from the preview's Super Admin settings, and removed the outdated AdSense cookie disclosure from the preview privacy text. The public preview source now contains no AdSense network/script/publisher references.


## Official job-detail links and application guidance — 16 December 2026

- Government job detail pages now expose the official website and, when distinct, the official notification as separate secure external links.
- Application instructions now direct candidates to follow the exact online/offline method stated in the official notification rather than assuming every recruitment is online.
- Updated the Employer sign-in preview label to accurately describe its secure handoff.
- Added a contract test for the official links and application-method wording.


## External-link safety review — 16 December 2026

- Official website, notification and PDF links on job-detail pages are now rendered only when their URL begins with HTTP or HTTPS; non-web schemes are not turned into clickable anchors.
- Added an automated contract test for the URL scheme guard and all three link placements.
- The existing Apply action continues to validate its destination before opening a new tab.


## Employer and candidate authentication review — 16 December 2026

- Read-only inspection of the connected production schema confirmed that `register_portal_role` is restricted to self-assignment of `job_seeker` or `company_member`; it does not permit self-assignment of admin or super-admin roles. Its SECURITY DEFINER implementation is limited to creating/updating the caller's own profile and creating the candidate profile when appropriate.
- Read-only RLS review confirmed employer job inserts require an active company membership and the matching market verification status to be `verified`; inserts are constrained to the signed-in creator and `pending_review` status. Public reads are restricted to published, in-deadline jobs and verified company status. No production rows or policies were changed.
- Fixed Employer registration/login handlers so network exceptions are shown to the user, busy state and disabled buttons are always reset, and a failed role setup does not leave a partial authenticated session active.
- Added a regression contract for Employer Auth network-failure recovery.
- Live email delivery, real candidate/employer sign-in and end-to-end portal submission remain untested because no dedicated test accounts were created; the production database remains read-only.


## 2026-12-16 — Portal failure recovery follow-up
- Seeker registration now signs out if role/profile setup fails after Supabase returns an authenticated session, preventing a partially configured session from lingering.
- Company verification submission catches rejected network calls and always re-enables its submit button.
- Indian private-job draft/review submission and international-job submission now catch network failures and always re-enable their submit buttons.
- Failure messages advise employers to check their submissions before retrying where a request may have reached the server but its response was lost.
- Added contract tests for these recovery paths.
- These changes are feature-branch only. No production website deployment or Supabase writes were performed.

- Job Seeker profile save now catches rejected network calls and always re-enables the save button. If basic contact details save but the extended profile write fails, the UI reports that partial outcome explicitly rather than implying the whole profile was saved.
- The profile/auth review confirmed the existing self-registration RPC creates the user's own `profiles` and `job_seeker_profiles` rows, only permits the `job_seeker` or `company_member` roles, and the inspected RLS policies scope profile and saved-job access to the signed-in user. Application inserts require the authenticated candidate ID and `applied` status.

- Job Alert creation and email-notification preference saves on the Job Seeker profile now also catch network failures and restore their controls, with clear failure messages.


## Candidate application-history mobile layout — 16 December 2026

- Replaced the Job Seeker preview's application-history HTML table with individual responsive cards showing the job, recorded date, status, and a link back to the job detail when that job is still in the current feed.
- Added a regression contract to prevent the candidate application-history view from reverting to a table.
- Saved Jobs remain candidate-scoped in the existing candidate_saved_jobs table, and application records remain candidate-scoped in government_job_applications; no schema or production data was changed.
- The previous integration validation run [49865475675](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49865475675) passed. The latest commit's validation run is [49866062057](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49866062057) and is being checked.
- All changes remain in the unmerged feature branch. Authenticated end-to-end tests and production deployment are still pending.

## Latest engineering checkpoint — 16 December 2026, 23:20 IST

Branch head at review: `055fc29ace385f549da7c73dcd6c109af7d0f8e7`  
Draft PR: [#115](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/pull/115)

### Latest validation
- Employer/Admin integration validation: PASS — [run 49866327816](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49866327816).
- Mobile Chromium browser smoke checks: PASS — [run 49866327905](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49866327905).
- The browser job completed all steps, including Chromium installation and mobile browser smoke checks.
- PR #115 remains open, Draft, unmerged and mergeable; latest reviewed head is `055fc29ace385f549da7c73dcd6c109af7d0f8e7`.
- The application-history cards and Saved Jobs failure-recovery regression tests are included in this branch checkpoint.

### Remaining gates (not represented as complete)
1. Authenticated seeker and employer end-to-end tests using dedicated test accounts.
2. Full visual parity review on actual mobile and desktop browsers.
3. A separate hosted interactive preview; the GitHub file URL is source code, not a live preview.
4. Review of official-source scanner/review controls and SEO/canonical/sitemap behaviour.
5. Owner approval before merge to `main` or production deployment.

### Safety
- Production `main`, GitHub Pages and the live custom domain remain unchanged.
- Supabase production schema, RLS, Edge Functions and rows remain unchanged by this feature-branch work.
- No merge or production deployment was performed.

## Resume access and deletion recovery — 16 December 2026

- Hardened the Job Seeker resume Open/Download action: it opens a browser tab synchronously to avoid popup blocking, then requests a short-lived signed URL; network or signing failures close the unused tab and display an actionable message.
- Hardened resume deletion: the candidate-owned metadata row is deleted first, then the private Storage object is removed. If Storage cleanup fails, the UI reports that the metadata is already deleted and flags the orphaned private file for support cleanup rather than leaving a broken resume entry.
- Both actions disable their buttons while pending and restore them in `finally`.
- Added integration contract assertions for the secure open, failure recovery, user-scoped metadata deletion and Storage cleanup warning.
- Feature-branch only. No production database or Storage writes were performed by this code change; these operations run only when an authenticated user invokes them.

## Latest mobile browser verification

- Added Playwright coverage for the actual Velai Vaasal preview at a 390px mobile viewport.
- The browser test verifies the preview loads, keeps its runtime TAMILAN CAREERS title, retains `noindex,nofollow`, renders the branded page, exposes only the Government Jobs search option, omits public Private/International navigation and AdSense widgets, avoids horizontal overflow, and produces no uncaught page errors.
- Corrected the browser assertion to match the preview's runtime title (the page intentionally sets it to `TAMILAN CAREERS` after rendering).
- Latest feature-branch head `c3de7160c4339c4c4609d45ad2af1641df1d98b2`: static regression, integration validation, and mobile browser smoke checks all passed.
- Authenticated end-to-end flows using real candidate/employer test accounts and real email delivery remain unverified. No production deployment or database writes were performed.


## Latest engineering and production SEO inspection — 16 December 2026

### Latest feature-branch validation
- Latest branch head before this documentation update: `326ba9bb830aeb4dc559f260637dde829edad2f2`.
- Static Regression: PASS — run [49869311732](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49869311732).
- Preview Integration Validation: PASS — run [49869311672](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49869311672).
- Mobile Chromium Browser Smoke: PASS — run [49869311619](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49869311619). The run completed Chromium installation and the mobile smoke step successfully.

### Read-only production SEO / discovery inspection (`main`)
- Homepage `index.html` declares canonical `https://tamilancareers.in/` and `index,follow,max-image-preview:large`.
- `robots.txt` points crawlers to `https://tamilancareers.in/sitemap.xml`.
- The sitemap index references `sitemap-static.xml` and `job-sitemap-1.xml`. All 27 static sitemap paths checked against the repository root file list; no missing paths were found.
- The job sitemap currently contains two Government Job detail URLs, each with a last-modified timestamp.
- The RSS feed currently describes Government, Private and International job updates. This description is stale against the intended Government-Jobs-only public presentation and should be corrected only as part of an approved production SEO/content update.
- The homepage retains the AdSense account-verification meta tag and hidden ad-placement CSS, but the inspected HTML contains no AdSense serving script, no `adsbygoogle.push` call, and no AdSense ad markup. Do not confuse the verification meta tag with an ad-serving integration.
- No production file, sitemap, RSS feed, DNS, GitHub Pages setting, Supabase row, or policy was changed during this inspection.

### Remaining gates
- Authenticated seeker/employer end-to-end testing with dedicated test accounts.
- Full mobile and desktop visual parity review and a separately hosted interactive preview.
- Review and reconcile production RSS wording and any residual advertising-review markup as part of the approved release plan; do not change production from this draft PR.
- Owner approval before merging PR #115 or deploying any production changes.


## Candidate Resume Library network-recovery hardening — 16 December 2026

- Hardened `student-profile.html` `loadResumes()` so rejected Supabase/network requests are caught and shown as an actionable Resume Library error instead of an unhandled rejected promise.
- Added a regression contract test that checks both the protected query and the rejected-request recovery message.
- Updated the Velai Vaasal validation workflow to run when `student-profile.html` changes, syntax-check its inline scripts, and include the file in pull-request path filters.
- Validation on commit `4fe8771e4013060c5c12778898bd60ab8cbf2766`:
  - Preview integration validation: PASS — [run 49870826772](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49870826772).
  - Candidate profile / resume regression tests and JavaScript syntax validation: PASS — included in the validation job.
  - Mobile Chromium browser smoke: PASS — [run 49870826691](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49870826691).
- This is code-level and browser-smoke validation only. Actual authenticated resume upload/open/delete still needs a real test account and was not claimed as completed.
- No production deployment or Supabase data/policy changes were made.


## Company table privilege hardening — 17 December 2026

- Added feature-branch-only migration `supabase/migrations/20261217014000_restrict_company_table_privileges.sql`.
- The migration revokes direct `INSERT` and broad `UPDATE` from `authenticated`, revokes the remaining direct column-level insert/update grants, removes `TRUNCATE`, `TRIGGER`, `REFERENCES`, and `MAINTAIN` from `anon` and `authenticated`, and restores only the six company profile update columns used by the employer portal.
- Existing SECURITY DEFINER company registration, employer draft submission, and Super Admin review RPCs remain executable by authenticated users; anonymous execution is not granted. The trigger guard remains non-callable directly by clients.
- Added a migration contract test. The first test attempt exposed a fragile regular-expression assertion; replaced it with direct SQL-fragment checks.
- Latest feature-branch commit: `529f449e21475292b88bf0f907515b3047eae7fb`.
- Validation on that commit: Integration Validation [run 49894697787](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49894697787), Publication Gate [run 49894697733](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49894697733), Browser Smoke [run 49894697710](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49894697710), and Static Regression [run 49894697583](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49894697583) all completed successfully.
- Read-only production privilege inspection confirmed that the existing broad grants are still present in production. This is expected until the migration is separately approved and applied. The migration has **not** been executed against production.
- PR #115 remains open and Draft. No production deployment, production database write, or merge was performed.


### Complete column-level privilege regression coverage — 17 December 2026

- Strengthened the company privilege migration contract test to extract the actual INSERT revoke list, UPDATE revoke list, and UPDATE grant allowlist independently.
- The test now verifies all 15 columns in `public.companies` are explicitly revoked for direct INSERT and UPDATE, and only the six employer profile fields are re-granted for UPDATE.
- The test explicitly rejects a verification-status column in the allowed grant list and rejects any direct INSERT grant.
- Latest code commit: `1f15018f50b95b9f7180ce5a823157eb1f270cfb`.
- Integration Validation: PASS — [run 49895235388](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49895235388).
- Integration Validation (PR validation): PASS — [run 49895249308](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49895249308).
- Static Regression: PASS — [run 49895249388](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49895249388).
- Browser Smoke: PASS — [run 49895249348](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49895249348).
- Publication Gate: PASS — [run 49895249325](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49895249325).
- Production Supabase was not modified. The privilege migration remains unapplied pending approval.


### Employer profile and Super Admin review network recovery — 17 December 2026

- Hardened the company profile save handler: rejected network requests now show an actionable error, the save control always unlocks, and the selected company label is updated only when the selector is present.
- Hardened the employer's additional-information response: uses the actual `sendResponse` button ID, catches rejected requests, and restores the button in `finally`.
- Hardened Super Admin company verification queue loading and review decisions: catches rejected requests, reports the failure, and restores the review action button. MFA and the existing review RPC remain required.
- Added contract tests for employer profile update scope/network recovery, additional-information response recovery, and Super Admin queue/review recovery.
- Latest code commit: `1a11538d516c48f4c64b7009faa8d69c4aacc474`.
- Employer/Admin Integration Validation: PASS — [run 49895954647](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49895954647).
- Previous related integration validation: PASS — [run 49895936501](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49895936501).
- Website Regression, Publication Gate, Browser Smoke, and Integration Validation all passed on the immediately preceding employer-recovery commit `cd16265dba2206e97f62eca5b72e68d013457980`.
- Production database and live site remain unchanged; the feature branch is not merged and the privilege migration remains unapplied.


## Government Job publication quality gate (17 Dec 2026)
- Added a Super Admin UI guard before changing a Government Job record to `published`.
- Publication is blocked unless the loaded record has a title, description, department/recruitment authority or employer, educational qualification details, and a valid HTTP(S) official notification URL.
- The status selector is restored to its previous value when the quality gate fails; no database update is attempted.
- Added a contract test for the publication guard and required fields.
- Code commit: `253ea5fe989c4ea42b6f99d065e2e56eab24f10b`; test commit: `eea5cdf3135fb0fd76020acf1d5ff97e53ee85b1`.
- CI runs for the latest test commit were not returned by the workflow-run lookup at the time of this update; automated test execution is therefore still pending verification.
- This is a client-side Super Admin workflow safeguard, not a database trigger/RPC enforcement. Production database policies and data remain unchanged; do not treat it as protection against direct privileged database writes.


## Database publication guard and audit inspection (17 Dec 2026)
- Read-only inspection of production schema confirmed `government_jobs` has the fields needed for a server-side publication gate: `job_title`, `description`, `education_level`, `employer_name`, `department_name`, `recruitment_authority`, and `official_notification_url`.
- Current RLS: public SELECT is restricted to `status='published'` and jobs whose deadline has not passed; authenticated Super Admin access uses `private.is_super_admin()`.
- Existing audit coverage already includes an AFTER INSERT/UPDATE/DELETE trigger on `government_jobs` calling `private.capture_super_admin_activity()`. It writes before/after JSON into `public.super_admin_activity_logs`; the table has Super Admin-only INSERT and SELECT policies. Avoid adding a duplicate audit table or duplicate trigger.
- Existing `private.require_super_admin_mfa()` checks authenticated user, Super Admin role, and JWT AAL2. Authenticated users do not have direct EXECUTE permission for this function, so a future trigger wrapper must be carefully designed (locked-down SECURITY DEFINER, empty search_path, fully qualified object names) if it invokes this helper.
- Proposed next server-side hardening: a BEFORE INSERT OR UPDATE OF status trigger on `government_jobs` that rejects any transition to `published` unless the caller is Super Admin with AAL2 and the required official notice/content fields are valid. The existing audit trigger should then record the accepted change. This is not implemented yet.
- No production SQL was executed beyond SELECT-only schema/policy/function inspection. No rows, policies, triggers, functions, or privileges were changed.
- Migration creation was deferred because the Supabase CLI is not installed in the available workspace; do not hand-create a migration and claim it was generated/validated by `supabase migration new`.


## Government publication timestamp consistency — 17 December 2026

- The Super Admin status-change handler now writes `published_at` when a job transitions into `published` (including re-publication).
- Draft/review/archive status changes do not overwrite an existing publication timestamp, preserving the original publication history until an explicit re-publication.
- Added an integration contract test for the transition rule.
- This is a feature-branch UI/backend payload correction; it does not replace the still-required database-side MFA/publication guard.
- No production database or deployment changes were made.


## Expired government job publication guard — 17 December 2026

- Super Admin publication validation now blocks a job whose application deadline is invalid or already in the past. This avoids marking an expired listing as published when public read policies intentionally hide expired jobs.
- Jobs without an application deadline remain eligible for publication, subject to the other official-notice and content checks.
- Added a regression contract for deadline validation.
- This is a feature-branch UI guard; server-side enforcement is still required to prevent direct API bypass.
- No production database or deployment changes were made.


## Government Job Directory MFA regression coverage — 17 December 2026

- Added a contract test ensuring the Super Admin Government Job Directory verifies the signed-in user, checks the `super_admin` role, and completes the shared MFA/AAL2 check before loading directory records.
- The test protects the existing authorization gate from accidental removal while publication validation and status transitions continue to evolve.
- No authorization logic or production database settings were changed in this test-only update.


## Executable Government Job publication validator tests — 17 December 2026

- Added runtime-level regression coverage for the publication validator, not only source-pattern assertions.
- Valid records without a deadline remain eligible; future deadlines pass; malformed and expired deadlines fail.
- Invalid URL strings and non-HTTP(S) protocols are rejected, and blank job titles fail validation.
- These are isolated code tests on the feature branch. They do not write to Supabase or change production publication rules.


## Verified Government publisher security regression coverage — 17 December 2026

- Added an integration contract covering the existing verified-notice Edge Function and atomic SQL publisher.
- The contract checks Super Admin role + AAL2 authorization or the signed scheduler path, dry-run as the default, bounded per-run publishing, fail-closed Owner module controls, and cursor advancement only during an explicit publish run.
- It also protects the atomic publisher's SECURITY DEFINER / empty search_path boundary, service-role-only execution, and registered HTTPS source-host check.
- This change adds tests only. No Edge Function deployment, SQL migration application, Supabase branch creation, production DB write, or live-site deployment was performed.


## SQL publisher NULL-safe verification hardening — 17 December 2026

- Reviewed the atomic verified-notice publisher against PostgreSQL NULL semantics.
- Manual evidence checks now use `IS DISTINCT FROM` for required boolean/string facts, and the duplicate status uses an empty-string fallback. Missing JSON evidence therefore blocks publication instead of potentially producing a NULL condition in a PL/pgSQL `IF` expression.
- The official notice URL HTTPS check also treats a missing URL as invalid.
- Added regression contracts for every required verification key and the missing-URL guard.
- Production migration history was checked read-only; this publisher migration is not recorded as applied there. The edit remains on the feature branch and has not been applied to any database.

- Extended the publisher contract test to verify the internal atomic RPC is executable only by `service_role`, with public/anon/authenticated execution revoked; the exposed wrapper remains `SECURITY INVOKER` and is also restricted to `service_role`.

- A further NULL-semantics review found that a missing notice category or extraction status could also leave a PL/pgSQL `IF` condition NULL. The atomic publisher now uses `IS DISTINCT FROM` for both fields, with a matching regression assertion. This remains a feature-branch migration edit only.

## No-cost disposable PostgreSQL migration verification — 17 December 2026

- Added a minimal SQL bootstrap schema and smoke fixture for the verified Government notice publisher migration.
- Added a GitHub Actions job using an ephemeral PostgreSQL 16 service container; it bootstraps only the minimum Supabase auth/table shape, applies the feature-branch migration, and verifies missing verification evidence and NULL category are rejected, while browser roles cannot execute the publisher RPC.
- The database exists only for the CI job and is discarded when the runner ends. This avoids creating a paid Supabase Development Branch and does not use production credentials or data.
- This is a migration compile/guard/ACL smoke test against a minimal disposable schema, not a full clone of the live Supabase project. Full integration still requires a complete local Supabase stack or dedicated test project.
- No paid resources were provisioned; no production DB or live website changes were made.

### Follow-up verification — 17 December 2026

- Expanded the disposable PostgreSQL smoke fixture to test both fail-closed cases and a complete verified-notice publication.
- The successful path now asserts exactly one Government job is inserted, the review record is marked published, and a repeated request returns idempotent success without creating a duplicate.
- Fixed a CI environment dependency: the Mangai control API PostgreSQL integration job previously failed before checkout because the hosted runner could not pull the `postgres:16` Docker image (registry authentication error). It now installs and starts PostgreSQL locally on the ephemeral GitHub runner, avoiding that image-pull dependency.
- The disposable publisher migration smoke job passed after the SQL fixture quoting correction. Website regression and employer/admin integration checks also passed on the same feature-branch head; other workflows are still being monitored.
- No Supabase branch or paid resource was created. Production remains untouched.

## Current verified checkpoint — 17 December 2026, latest review

- Current implementation branch head reviewed: `7f7c7c5211eb7640076c1044f54025b27615e409`.
- GitHub Actions on that exact head: all five workflows completed successfully — Job automation publication-gate tests (run 49917111432), Velai Vaasal and Employer/Admin integration validation (run 49917111115), Website Regression Checks (run 49917110966), Website Browser Smoke Checks (run 49917110964), and Mangaiyarkarasi Control API Checks (run 49917111066).
- Each workflow's job list was inspected; all jobs completed successfully, including disposable PostgreSQL migration smoke, Employer/Admin integration, mobile browser smoke, local Supabase Auth/MFA integration, Postgres integration, and Deno checks.
- PR #115 is Open, Ready for Review (not Draft), and mergeable. No GitHub review submissions or inline review threads were present at the time of inspection. This supersedes earlier statements in this document that the PR was Draft or that workflows were still being monitored.
- Read-only source review rechecked Employer Auth, Company Portal, Job Seeker profile/resume actions, the Velai Vaasal preview's saved-job/application actions, and Super Admin company verification document access. The code continues to scope candidate saved jobs by authenticated user ID and application history by candidate ID; resume metadata operations are user-scoped; employer operations use the active company membership and existing review RPCs; Super Admin document links are short-lived signed URLs behind the existing role/MFA gate.
- No obvious new source-level blocker was confirmed during this pass. This is not a substitute for exercising the authenticated flows with dedicated test accounts.
- Visual review of a hosted feature-branch preview remains pending. The connected browser could not be accessed from this ChatGPT browser context, and the GitHub source URL is not a live interactive preview.
- Authenticated end-to-end testing and actual document opening remain pending because no dedicated test accounts or test credentials are available. No production data or credentials were used.
- No production deployment, PR merge, production Supabase migration, or production data change was performed.

## Latest source-review fixes — 17 December 2026

- Employer Auth confirmation-email resend now catches rejected network requests, displays a recovery message, and always re-enables the Resend button in `finally`.
- Super Admin Company Verification HTML now uses an actual newline between adjacent script tags instead of rendering a literal backslash-n text sequence.
- These are feature-branch-only UI/robustness fixes. No Auth users, emails, company records, documents, or production data were changed by the commits.
- Commits: `fb4994ec661039657022963277f460ccaede1e2e` (Employer Auth) and `d3deff227db68ceb92e2ac4c6354a7557a4fe2a7` (Super Admin markup; current head).
- Validation for the code-fix commit `d3deff227db68ceb92e2ac4c6354a7557a4fe2a7`: Employer/Admin integration workflow PASS — [run 49918528458](https://github.com/arulmuruganbe5540-prog/TAMILAN-CAREERS/actions/runs/49918528458), including the `validate-preview` job. The subsequent commit `65ac4b24418eabd76e5d57df1315f6a0201076d9` only updates this status document; no new code was added.
- PR remains open, Ready for Review, and unmerged. No production deployment or Supabase mutation was performed.
