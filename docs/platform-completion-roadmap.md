# TAMILAN CAREERS — Platform Completion Roadmap

Baseline: GitHub `main` branch, inspected 2026-12-02.
Tracking branch: `platform-completion-tracker`.
This is a planning/audit document only. It does not change production, publish jobs, deploy code, or modify database records.

## Working order

Status legend: `DONE` = verified complete; `IN PROGRESS` = partly inspected/implemented but not fully verified; `NOT STARTED` = still requires implementation or verification; `BLOCKED` = depends on an earlier step.

### Phase 1 — Public website foundation
- [x] DONE — Static local-link target check completed across all 89 HTML pages (run `46933144104`; 12 regression tests passed).
- [x] DONE — Mobile browser smoke checks passed on 10 core pages (run `46932862889`; 390×844, auth guards/forms, market labels, language behavior).
- [x] DONE — All 89 HTML pages passed Chromium checks at mobile (390×844), tablet (768×1024), and desktop (1366×900) widths; all loaded, had title/viewport metadata, and showed no root horizontal overflow (run `46933532220`).
- [x] DONE — Static regression checks passed on review branch (run `46932942221`; 11 tests passed, 0 failed).
- [x] DONE — Fixture-based Chromium checks verify Government Jobs filters and 10-row pagination, plus independent Private and International pagination (run `46933710628`).
- [ ] NOT STARTED — Verify homepage section pagination, qualification cards, and state navigation.
- [x] DONE — Government, Private, and International listing tables are checked independently with isolated test fixtures.
- [x] DONE — Private and International detail pages now expose only employer-provided application URLs; the internal TAMILAN CAREERS form CTA was removed (13 static regression tests passed, run `46933834878`).
- [x] DONE — All 89 HTML pages loaded in Chromium at 390×844, 768×1024, and 1366×900 with no root horizontal overflow (run `46933532220`).
- [x] DONE — Root horizontal-overflow checks at mobile/tablet/desktop passed after fixing two preview-page grid sizing issues (run `46933532220`).
- [ ] NOT STARTED — Complete human visual design review at tablet and desktop sizes.
- [ ] NOT STARTED — Check accessibility basics, empty/error/loading states, and console errors.
- [ ] NOT STARTED — Verify real Supabase-backed listing/auth flows and RLS; current filter/pagination browser checks use isolated mock fixtures.
- [ ] NOT STARTED — Verify SEO metadata, canonical URLs, structured data, sitemap coverage, and AdSense-safe ad slots.

Initial confirmed files on main: `index.html`, `government-jobs.html`, `private-jobs.html`, `international-jobs.html`, `state-jobs.html`, `manifest.json`, `service-worker.js`, `sitemap.xml`, `robots.txt`.

### Phase 2 — Mangaiyarkarasi Super Admin foundation
- [ ] IN PROGRESS — Dashboard and Mangai Control Center files exist; verify all links, access gates, and real data.
- [x] DONE — English-default Super Admin language fix implemented on review branch and covered by passing tests; PR #34 remains unmerged.
- [ ] NOT STARTED — Simplify the Admin navigation and ensure consistent English-language premium UI.
- [x] DONE — Preliminary read-only Supabase security/RLS audit completed; 95/95 public tables have RLS, 192 public policies, no UPDATE policies missing WITH CHECK, no user_metadata-based policy checks; see `docs/phase2-supabase-security-audit.md`.
- [!] BLOCKER — Super Admin MFA is not enforced end-to-end: login checks role but does not challenge TOTP; dashboard requires AAL2 only if a verified factor already exists; several direct-write admin pages and 45 public-schema write policies across 39 tables check Super Admin role without AAL2. See `docs/phase2-supabase-security-audit.md`. Production policy changes require reviewed migration and explicit approval.
- [ ] IN PROGRESS — Complete line-by-line review of 31 authenticated-callable SECURITY DEFINER RPCs, confirm private schema exposure, and verify Super Admin role/MFA/AAL2 gates end-to-end.
- [ ] NOT STARTED — Repair login TOTP challenge/enrollment routing and add AAL2 gates to every Super Admin direct-write policy after approval.
- [ ] NOT STARTED — Verify session expiry and audit logging end-to-end.
- [ ] NOT STARTED — Verify all control actions have safe preview/confirmation and clear failure messages.
- [ ] NOT STARTED — Review Supabase Auth leaked-password protection setting; Advisor recommends enabling it, but no setting was changed.

Confirmed files on main include `super-admin.html`, `super-admin-login.html`, `mangai-control-center.html`, `super-admin-control-center.html`, `super-admin-security.html`, and `super-admin-system-health.html`.

### Phase 3 — Live Website Editor / Digital Twin
- [x] DONE — Located current Control Center roadmap card; it labels Live Visual Website Builder as requiring integration. Full editor workflow is not implemented/verified.
- [ ] NOT STARTED — Implement page selection, visual editing, responsive preview, and before/after comparison.
- [ ] NOT STARTED — Add draft, version history, rollback, and explicit publish confirmation.
- [ ] NOT STARTED — Ensure editor controls are never visible to public visitors.

### Phase 4 — Independent job systems
- [ ] NOT STARTED — Verify Government job schema, listing, details, and official Apply routing.
- [ ] NOT STARTED — Verify Indian Private job schema, listing, details, employer Apply routing.
- [ ] NOT STARTED — Verify International job schema, listing, details, employer Apply routing.
- [ ] NOT STARTED — Verify independent permissions, templates, filters, and data boundaries.
- [ ] BLOCKED — Job discovery/scanning/auto-publishing stays out of scope until the platform foundation is complete.

### Phase 5 — Tamil language rules
- [ ] NOT STARTED — Future Tamil Nadu Government jobs: Tamil public-facing content.
- [ ] NOT STARTED — Tamil Nadu-located Indian Private jobs: Tamil public-facing content.
- [ ] NOT STARTED — Central, other-state, and International jobs: English.
- [ ] NOT STARTED — Super Admin interface remains English.
- [ ] DONE — Requirement confirmed: do not bulk-translate or alter already-published legacy Tamil Nadu posts.

### Phase 6 — Notification system
- [ ] IN PROGRESS — Admin notification-management page exists; persistent public bell not confirmed by source audit.
- [ ] NOT STARTED — Verify bell size/state before and after login, unread count, job-specific alerts, and mobile behavior.
- [ ] NOT STARTED — Verify push/email permissions, opt-in/out, deduplication, and delivery logs.

### Phase 7 — Security, reliability, and mobile
- [ ] IN PROGRESS — Security and system-health pages exist; complete end-to-end checks.
- [ ] DONE — Encrypted database backup workflow has a successful run recorded (run 46924250094); restore drill remains pending.
- [ ] NOT STARTED — Perform restore test and document recovery steps.
- [ ] NOT STARTED — Test PWA install/offline/update behavior.
- [ ] NOT STARTED — Confirm Android packaging path and ensure ads never obscure job details or Apply actions.

### Phase 8 — Final launch readiness
- [ ] NOT STARTED — Run full regression tests on the final integrated branch.
- [ ] NOT STARTED — Confirm sitemap, Search Console, analytics, and AdSense presentation.
- [ ] NOT STARTED — Review all open PRs/branch divergence and resolve safely.
- [ ] BLOCKED — Production deployment only after checks pass and explicit owner approval.

## Initial audit notes (2026-12-02)
- Phase 1 audit report: `docs/phase1-public-website-audit.md` on `platform-completion-tracker`.
- Static local-link check passed across all 89 HTML pages; all local href/src targets resolved (run `46933144104`).
- Review branch `platform-phase1-english-admin` passed Browser Smoke run `46933532220` (all 89 pages at mobile/tablet/desktop widths; no root horizontal overflow), fixture-based listing checks run `46933710628`, and Browser Smoke after employer Apply changes run `46933809283`.
- Static Regression run `46933834878` passed 13 tests, including employer-only Private/International Apply routing; PR #34 is open and unmerged.
- Responsive overflow defects found in `mangaiyarkarasi-master-control-preview.html` and `website-design-preview.html` were fixed on the review branch and verified by the passing three-viewport browser run.
- Removed internal TAMILAN CAREERS application-form CTAs from Private and International detail pages; Apply now points to the employer-provided application URL, with an unavailable/fallback state if none is provided.
- English-default Admin language fix includes migration away from the legacy saved-language key so old Tamil preference does not override English default.
- Three Super Admin pages previously declared `lang=ta`; the review branch updates them to `lang=en` and the shared helper defaults to English. PR #34 remains unmerged.
- Public homepage and core job category pages are present on `main`.
- Super Admin dashboard and multiple control pages are present on `main`; presence does not prove all actions are functional.
- The notification-management page exists. Public bell behavior has not yet been confirmed on every page.
- A live editor page/flow has not yet been confirmed.
- Open PR #24 (`plan6-tamil-experience`) is unmerged and reported non-mergeable; do not merge as part of this roadmap.
- No production database changes or job publication actions are authorized by this roadmap.

## Rule for updating this tracker
Only mark an item DONE after its implementation and relevant tests are verified. Record the tested route/file and test result when changing status.
