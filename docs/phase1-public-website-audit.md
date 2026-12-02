# Phase 1 — Public Website Initial Audit

Date: 2026-12-02
Baseline: `main` branch at `38401b05dd693fe014281eecf3dd453b63ff93c4`
Audit branch: `platform-completion-tracker`

## Scope completed

A source-level route/link inventory was performed on 36 high-priority pages covering:
- Homepage and Government / Central / State / Tamil Nadu Government listings
- Private and International listings
- Qualification pages (8th, 10th, 12th, ITI, Diploma, Degree, Postgraduate)
- Police Jobs and exam pages (Exam Date, Admit Card, Results, Entrance Exam)
- Government / Private / International job details
- Job seeker and employer authentication entry points
- Super Admin login, dashboard, Mangai Control Center, Control Center, notifications, security, system health, review center, and the three job admin areas

## Verified results

- All 36 selected files were retrievable from the `main` branch.
- At the initial baseline, three admin pages declared `lang="ta"`; a separate review branch now changes those documents to `lang="en"` and changes the shared Admin language helper default to English.
- Static relative `href` / `src` references in the 36 selected pages were initially checked against the repository tree. The expanded CI audit then checked all 89 HTML pages; all local `href` / `src` targets resolved (site-root `/` correctly maps to `index.html`; regression run `46933144104`).
- Core public pages inspected include mobile viewport metadata and separate Private / International entry pages.
- Existing regression and browser smoke test files are present: `tests/regression/site-regression.test.mjs` and `tests/browser/site-smoke.mjs`.
- Existing workflow files are present for static regression and browser smoke checks.
- On `platform-phase1-english-admin`, the mobile Browser Smoke workflow completed successfully (run `46932862889`): auth form validation/visibility, guarded routes, market labels, and English-default/Tamil-opt-in language behavior.
- Expanded Chromium checks load every HTML page at 390×844, 768×1024, and 1366×900 and assert that the page root has no horizontal overflow. Two design-preview pages initially failed; their responsive grid sizing was corrected on the review branch, and the expanded test then passed (run `46933532220`).
- Isolated fixture-based browser checks now verify Government Jobs pagination (10 rows, next/previous) and Government type / qualification filters, plus separate Private and International pagination (run `46933710628`; Browser Smoke passed).
- Private and International detail pages previously exposed an internal TAMILAN CAREERS application form alongside employer links. The review branch removes those internal form CTAs so the Apply action uses only the employer-provided `application_url`; if absent, the page displays an unavailable message and employer website fallback. Static regression verifies this behavior (13 passed, 0 failed; run `46933834878`), and browser smoke passed after both detail-page changes (run `46933809283`).
- The Static Regression workflow completed successfully (run `46932942221`: 11 tests passed, 0 failed). An expanded run added the all-89-page link check and passed (run `46933144104`: 12 tests passed, 0 failed).
- The English-admin, two responsive-preview fixes, listing-flow test coverage, and employer-only Apply routing fix remain in open PR #34 and have not been merged or deployed.

## Issues / work still required

1. **Admin language consistency:** The review branch changes the three affected documents to `lang="en"`, sets the shared language helper to English by default, and uses a new preference key so an old saved Tamil preference does not silently override the new default. Tamil remains an optional user-selected language. PR #34 is awaiting review/merge; production is unchanged.
2. **Live Website Editor:** `super-admin-control-center.html` shows a “Live Visual Website Builder” roadmap card marked as needing integration. A complete edit → preview → compare → approve → publish → rollback workflow has not been verified.
3. **Public notification bell:** Admin notification management exists, but this source audit did not establish that a persistent public bell is implemented consistently across all public pages.
4. **Runtime behavior:** Isolated fixture-based browser checks cover public listing filters/pagination and employer-only Apply link construction. Real Supabase queries, authentication, RLS policies, and live form submissions still require separate protected-environment verification.
5. **Responsive layout:** All 89 local HTML pages passed root horizontal-overflow checks at mobile, tablet, and desktop viewport sizes in Chromium (run `46933532220`). This is a layout smoke check, not a full visual design review or live-domain test.
6. **Production reachability:** Direct website fetch through the available web preview was unavailable, so this report makes no claim that the live domain is currently reachable or healthy.

## Current Phase 1 status

- [x] Initial public/admin route inventory for the 36-page core sample
- [x] Static local-link target check for all 89 HTML pages
- [x] Full 89-page HTML inventory and local-link audit
- [x] Run static regression tests on the review branch (11 passed, 0 failed; run `46932942221`)
- [x] Run mobile browser smoke tests on the review branch (success; run `46932862889`)
- [x] Verify all 89 HTML pages load in a 390×844 Chromium viewport and declare title/viewport metadata (run `46933176002`)
- [x] Verify root horizontal overflow across all 89 HTML pages at 390px, 768px, and 1366px Chromium viewports (run `46933532220`)
- [x] Verify fixture-based Government filters/pagination and separate Private/International pagination in Chromium (run `46933710628`)
- [x] Verify Private/International detail pages expose employer-only application destinations (run `46933834878`; 13 tests passed)
- [ ] Verify real Supabase data flows, authentication, RLS, and form submissions
- [x] Fix confirmed Super Admin language-default defect in a review branch and re-run tests
- [ ] Complete full 89-page HTML inventory and link audit

## Safety

Read-only source inspection only. No production files, database records, job listings, or live website deployment were changed.

## Additional focused findings

- Homepage and Government Jobs source contain notification-related text/hooks, but neither has a bell element or push subscription code in the inspected source.
- Private Jobs and International Jobs have no notification implementation markers in their page source.
- The inspected homepage, Government, Private, and International pages do not contain `PushManager` or `subscribe()` logic. The existing service worker is present, but push delivery is not established.
- The Admin Control Center's “Live Visual Website Builder” is a roadmap card, not a working editor: the source describes it as needing integration. No verified editor page workflow or publish/rollback implementation was found in this inspection.
- The notification Admin page exists, but an admin notification composer is not the same as a public notification bell or push subscription flow.
