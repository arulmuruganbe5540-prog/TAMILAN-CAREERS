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
- All 36 declared `<html lang="en">` except three admin pages: `super-admin-control-center.html`, `super-admin-notifications.html`, and `super-admin-review-center.html` declare `lang="ta"`.
- Static relative `href` / `src` references in the 36 selected pages were checked against the repository tree. No missing local target was found in this sample.
- Core public pages inspected include mobile viewport metadata and separate Private / International entry pages.
- Existing regression and browser smoke test files are present: `tests/regression/site-regression.test.mjs` and `tests/browser/site-smoke.mjs`.
- Existing workflow files are present for static regression and browser smoke checks.

## Issues / work still required

1. **Admin language consistency:** The three pages above declare Tamil as their document language and contain Tamil UI text. User requirement is English Super Admin UI. Inspect `admin-language.js` and verify the initial rendered language and accessibility language metadata before changing them.
2. **Live Website Editor:** `super-admin-control-center.html` shows a “Live Visual Website Builder” roadmap card marked as needing integration. A complete edit → preview → compare → approve → publish → rollback workflow has not been verified.
3. **Public notification bell:** Admin notification management exists, but this source audit did not establish that a persistent public bell is implemented consistently across all public pages.
4. **Runtime behavior:** Static link checks do not prove that Supabase queries, authentication, RLS, filters, pagination, Apply routing, or forms work at runtime.
5. **Mobile visual quality:** Viewport metadata and responsive CSS exist, but no new live Chromium session was executed in this audit.
6. **Production reachability:** Direct website fetch through the available web preview was unavailable, so this report makes no claim that the live domain is currently reachable or healthy.

## Current Phase 1 status

- [x] Initial public/admin route inventory for the 36-page core sample
- [x] Static local-link target check for those 36 pages
- [ ] Full 89-page HTML inventory and link audit
- [ ] Run the current static regression test suite against this exact baseline
- [ ] Run browser smoke tests against this exact baseline
- [ ] Verify live mobile layout and runtime data flows
- [ ] Fix confirmed Phase 1 defects in a review branch and re-run tests

## Safety

Read-only source inspection only. No production files, database records, job listings, or live website deployment were changed.

## Additional focused findings

- Homepage and Government Jobs source contain notification-related text/hooks, but neither has a bell element or push subscription code in the inspected source.
- Private Jobs and International Jobs have no notification implementation markers in their page source.
- The inspected homepage, Government, Private, and International pages do not contain `PushManager` or `subscribe()` logic. The existing service worker is present, but push delivery is not established.
- The Admin Control Center's “Live Visual Website Builder” is a roadmap card, not a working editor: the source describes it as needing integration. No verified editor page workflow or publish/rollback implementation was found in this inspection.
- The notification Admin page exists, but an admin notification composer is not the same as a public notification bell or push subscription flow.
