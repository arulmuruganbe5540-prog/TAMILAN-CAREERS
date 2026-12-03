# TAMILAN CAREERS — Repository and Supabase Audit (2026-12-03)

## Scope inspected
- GitHub repository: arulmuruganbe5540-prog/TAMILAN-CAREERS
- Default branch: main
- Production branch snapshot: 326edbade7eceae3236a830c29e6189bfeb6a473
- Repository inventory: 178 tracked files, approximately 2.06 MB.
- Isolated working branch: rebuild/clean-audit-2026-12-03
- Preserved pre-cleanup snapshot branch: archive/pre-cleanup-2026-12-03
- Supabase project: TamilanCareers (qkmljuuusfjowexvybvy), ap-south-1, PostgreSQL 17, ACTIVE_HEALTHY.

## Safe cleanup performed on working branch only
Removed these standalone demonstration / preview HTML pages from the rebuild branch:
- expand-demo.html
- jobs-orbit-demo.html
- jobs-table-style-demo.html
- registration-background-demo.html
- website-design-preview.html
- welcome-theme-demo.html

These were standalone demo/preview pages, not production navigation targets in the inspected homepage and not listed in the sitemap generator's static page list. The archive branch preserves the original versions. No production branch or live deployment was changed.

## Important files retained
- CNAME, ads.txt, robots.txt, sitemap.xml and job sitemap files.
- Homepage, public job/category/detail pages, legal/help pages and Super Admin pages.
- Supabase migrations, Edge Function source, database tests, browser tests and regression tests.
- GitHub Actions workflows for sitemap refresh, monitoring, browser/regression checks, automation gates and backup/restore verification.
- PWA manifest, service worker, app icon and shared site styles.

## Supabase read-only findings
- Project is ACTIVE_HEALTHY on PostgreSQL 17.
- Public tables observed have Row Level Security enabled.
- Current advisor output includes warnings:
  - Leaked Password Protection disabled (1).
  - Auth RLS initialization-plan performance findings (3).
  - SECURITY DEFINER RPC functions executable by authenticated users (31); each function's intended authorization must be reviewed before changing grants or security mode.
  - Multiple permissive RLS policies (44).
  - Two private-schema rate-limit tables with RLS enabled and no policies (review intended private-schema access model).
  - Two unindexed foreign keys.
  - 107 unused-index notices; do not mass-delete indexes without workload and dependency review.
- No database data, migrations, Edge Functions, cron schedules or secrets were changed.

## Open audit items
- Complete repository-wide cross-reference checks before removing any additional files.
- Inspect all public routes and shared scripts/styles for broken or duplicate functionality.
- Review Supabase RLS / SECURITY DEFINER findings function-by-function; do not blanket revoke permissions.
- Verify backup workflow end-to-end; the repository workflow requires SUPABASE_DB_URL and BACKUP_ENCRYPTION_KEY secrets.
- Verify AdSense-specific page/content findings from the actual AdSense review notice; repository inspection alone cannot establish the reason for rejection.
- Run full browser and regression tests before any production deployment.

## Change discipline
This audit is a snapshot, not permission to delete production data or reset the Supabase project. Keep the production main branch and live website unchanged until the rebuild passes all release acceptance gates and the user approves publication.


## Existing CI evidence observed (main / prior review branches)
- 2026-12-03 10:59 UTC: 24x7 Website Monitor completed successfully on main.
- 2026-12-03 08:55 UTC: Refresh job sitemaps completed successfully on main.
- 2026-12-03 08:01 UTC: GitHub Pages build/deployment completed successfully on main.
- 2026-12-03 08:00 UTC: Browser Smoke Checks and Website Regression Checks completed successfully on branch adsense-content-quality-review.
- These are prior-branch/main results, not a test run of this cleanup branch. The cleanup branch still needs its own browser and regression verification before release.
