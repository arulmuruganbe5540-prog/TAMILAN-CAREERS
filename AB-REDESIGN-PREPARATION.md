# TAMILAN CAREERS — AB Redesign Preparation Plan

Status: PREVIEW ONLY. Production frontend files remain unchanged. A separate approved Supabase cleanup permanently deleted 147 government_jobs rows; dependent 67 government_job_translations rows and 1 government_job_post_messages row were removed by existing ON DELETE CASCADE constraints. Private and International job tables were already empty. Scanner/source/review queues and schedules were preserved.

## Preserve without alteration
- Google AdSense ownership meta tag and publisher account reference.
- Google Search Console verification and sitemap endpoints.
- GA4 measurement tag and page analytics.
- robots.txt, ads.txt, sitemap generator and static sitemap.
- Privacy Policy, Terms, About, Contact and other trust/compliance pages.
- GitHub Pages domain, HTTPS, PWA manifest/service worker and app assets.
- Supabase project, migrations, RLS policies, Auth, Super Admin roles and backup workflows.
- Government source registry, scan history, notice review queue, notice extraction and ingest functions.
- International/external source registry, candidate queue, scanner and analysis functions.
- Job alerts, notifications, translations, exam updates/resources and festival/community content unless separately approved.

## AB job detail standard
- No HTML tables for job information. Use responsive fact cards and readable content sections.
- Use only source-backed values. Omit fields absent from the official notification; never fabricate.
- Show official source PDF, recruiting authority site and actual application link separately.
- Clearly mark expired jobs and remove expired vacancies from active listings.
- Build JobPosting JSON-LD per individual job detail URL only when required fields are available.
- Include title, description, datePosted, hiringOrganization, validThrough, location/employment details where supported by the source.
- Ensure page canonical URL, title, description, sitemap entry and indexing notifications agree.
- Avoid fake ratings, fake counters, empty placeholders, fake Apply buttons, indefinite loading states and intrusive ads.

## Super Admin — retain only operational controls
1. Secure sign-in and role authorization.
2. Government Sources: source registry, scan now, scan history, notices/review queue, extraction, edit, verify, publish.
3. International Sources: registered sources, scan now, candidate review, verify, edit, publish.
4. Job Manager: Government / Indian Private / International separated; create, edit, preview, publish, expire, unpublish.
5. SEO & Google: per-job metadata, JobPosting validation, sitemap/indexing status, Search Console/AdSense verification status (read-only unless an official API is configured).
6. Notifications: job alerts and delivery status.
7. System Health: real scanner/API errors, last successful run and retry action.
8. Activity log and essential security controls.

Remove from the Super Admin navigation only after verifying each module has no live dependency. Do not delete database tables, Edge Functions, migrations, schedules or secrets merely because a UI page is hidden.

## Before any destructive action
- Produce a dependency map for each job table and all foreign keys, triggers, RPCs, RLS policies, Edge Functions, scheduled jobs, sitemaps and notification links.
- Identify job-only rows separately from source/review/history/SEO/notification records.
- Show the exact deletion scope and retained row counts for user approval.
- Never delete source registries, scan/review queues, SEO/Google infrastructure, backups or non-job content as part of a job-post cleanup.
- Run preview tests on this branch first. Production cleanup requires a separate explicit approval.

## Preview files
- ab-homepage-preview.html — AB home preview with links to the three separate listing previews; noindex/nofollow.
- ab-government-jobs-preview.html — Government Jobs AB cards, search, deadline sort, 10-item pagination; reads published government_jobs only.
- ab-private-jobs-preview.html — Indian Private Jobs AB cards, search, deadline sort, 10-item pagination; reads published private_jobs only.
- ab-international-jobs-preview.html — International Jobs AB cards, search, deadline sort, 10-item pagination; reads published international_jobs only.
- ab-job-details-preview.html — Universal AB detail preview for Government / Private / International, source/Apply links only when present, expired label, JobPosting JSON-LD; noindex/nofollow.
- ab-super-admin-preview.html — Proposed compact Blogger-style operations navigation; noindex/nofollow.
- ab-government-job-details-preview.html — Earlier Government-only AB details draft.


## Preview QA checkpoint (5 Dec 2026)
- Confirmed the three AB listing pages contain `noindex,nofollow`, published-only table filters, search, 10-item pagination and links to the shared typed detail route.
- Confirmed the shared detail page omits absent source fields, keeps the expired notice, and only emits JobPosting structured data when required title, description, posted date and hiring-organisation data exist.
- Confirmed all 13 linked Super Admin route files exist in this preview branch. Source inspection found each operational route checks the Supabase session and the `user_roles.role = 'super_admin'` role before loading its protected workspace.
- The Blogger-style navigation landing page is a static preview/navigation page; it does not itself expose live administrative data. Its linked operational pages retain their own authorization checks.
- These are repository/source inspections only. A real signed-in / unauthorized browser test and a CI run for the current preview head have not yet been recorded. Do not treat source checks as runtime security or browser-test proof.
- No files on production `main` were changed, and this preview has not been deployed or merged.
