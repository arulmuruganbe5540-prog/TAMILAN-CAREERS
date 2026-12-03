# TAMILAN CAREERS — Frozen Rebuild Master Specification

Status: Working specification for the isolated rebuild branch. Do not publish to production until all acceptance checks pass.

## 1. Operating rules
- Work from this single document and the user's approved requirements; do not introduce new features or redesign directions mid-task.
- Finish and verify one phase before starting the next.
- Never report a task as complete without evidence from a test, inspection, or successful deployment.
- Keep a changelog and a clear completed / pending / blocked checklist.
- No paid service, API, hosting upgrade, or new subscription without explicit approval.
- Never delete production data, Supabase migrations, security policies, secrets, or user records as part of website-file cleanup.
- Keep the current production site untouched until the rebuild is verified and the user explicitly approves release.

## 2. Hosting and existing infrastructure
- Keep the existing custom domain: https://tamilancareers.in/
- Keep GitHub Pages deployment and the existing Supabase project unless a later verified technical reason requires a change.
- Keep the CNAME, robots.txt, sitemap files, ads.txt, manifest, service worker, analytics integration, workflows, tests, and database migrations unless a dependency audit proves a file is obsolete.
- Do not switch to Blogger as part of this rebuild.

## 3. Public website structure
- General site interface and navigation remain English-only; do not add a language selector.
- Brand/header: WWW.TAMILANCAREERS.IN / TAMILAN CAREERS, clean readable colors, responsive mobile-first layout, compact cards and tables.
- Homepage primary focus: Government Jobs and Exam Updates.
- Keep Private Jobs and International Jobs as separate, visually distinct slim links/rows near the title; do not mix them into Government Jobs sections or menus.
- Show homepage sections in a clear scrollable sequence with short introductions and tables/cards: Latest Government Jobs, Government Notifications, Central Government, All State Government, qualification-wise jobs, entrance exams, exam dates, admit cards, results, answer keys, admissions, closing-soon items, and daily updates.
- Use concise initial lists (about 10 items per section) with clear View All links to dedicated pages.
- Provide Central Government and All State/UT navigation. State selection must cover all Indian states and union territories.
- Government qualification pages/categories include 8th, 10th, 12th, ITI, Diploma, Degree and PG where applicable.
- Government job tables use 10-row pagination. Police Jobs page should not have a search control.
- Keep policy/help pages such as About, Contact, Privacy, Terms and Disclaimer accessible.

## 4. Independent job systems
- Government, Indian Private, and International jobs must remain independent in database tables, pages, permissions, templates, admin workflows, sitemaps and publication rules.
- Government Apply links must point to the official government application destination.
- Indian Private and International Apply links must point to the employer's official careers page or authorized ATS; do not route to discovery portals unless genuinely authorized.
- Preserve official source URLs, verification evidence, timestamps, duplicate checks, expiry checks and audit history.
- Do not invent or infer eligibility, salary, vacancies, deadlines, visa/work authorization or employer facts.
- Government intake: official-source discovery, verification and duplicate checks; only sufficiently verified posts enter the admin publication flow.
- Private and International intake: separate credible employer-source discovery and verification; preserve each market's distinct rules.

## 5. Language rules
- Keep general navigation, site chrome and Super Admin interface in English.
- Future Tamil Nadu Government job public content should be in Tamil, with English/source facts retained for verification and admin preview.
- Future Indian Private jobs located in Tamil Nadu should be displayed in Tamil.
- Do not spend effort translating already-published older Tamil Nadu Government posts; leave existing published/expired content unchanged unless the user explicitly requests an update.

## 6. Super Admin / Mangaiyarkarasi
- Super Admin access must remain private and role-restricted; no public Super Admin registration.
- Keep the Mangaiyarkarasi control experience premium, simple, readable and not crowded.
- Provide separate Government, Indian Private and International controls and posting forms.
- Keep the authenticated Super Admin live website editor: preview/edit/save/publish controls must never appear to public visitors.
- Preserve security gates, audit logs and current authentication behavior unless a reviewed security change is required.

## 7. Notifications
- Preserve the homepage Tamilan Careers Notification Alert bell.
- Larger before login and compact after login; subtle motion, optional sound, unread count and job/account-specific notifications.
- Notification actions must not obstruct job details, navigation or Apply buttons.

## 8. AdSense and SEO
- Make the site AdSense-policy ready: useful original content, clear About/Contact/Privacy/Terms/Disclaimer, navigable structure, no thin demo pages in production navigation/indexing, and no misleading/obstructive ad placements.
- Ads must not cover job information, navigation or Apply buttons; avoid empty decorative ad gaps.
- Keep publisher verification / ads.txt correct for the existing publisher account.
- Maintain valid canonical URLs, robots directives, XML sitemaps and structured, factual job content.
- SEO metadata and hidden tags must remain relevant and truthful; no keyword stuffing, doorway pages, fake job posts or guaranteed-ranking claims.

## 9. Release acceptance gates
1. Repository file/reference audit complete; no unexplained deletions.
2. All active page links, scripts, styles, assets and route targets resolve.
3. Government / Private / International flows remain separate and work.
4. Public and Super Admin access boundaries pass tests.
5. Mobile and desktop browser smoke/regression checks pass.
6. SEO, sitemap, robots, canonical, ads.txt and policy pages checked.
7. Supabase schema, RLS, functions and existing data are preserved; warnings are reviewed and fixed only with verified safe changes.
8. Backup/restore procedure is tested without restoring over production.
9. Final production release is performed only after user approval.
