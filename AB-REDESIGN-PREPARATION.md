# TAMILAN CAREERS — AB Redesign Preparation Plan

Status: PREVIEW ONLY. No production files, database rows, schedules, credentials, Google verification, or backups have been deleted or changed.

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
- ab-government-job-details-preview.html — AB card-based job detail preview, noindex/nofollow, reads only a real published government_jobs record by UUID.
