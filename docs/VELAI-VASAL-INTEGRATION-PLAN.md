# வேலை வாசல் → TAMILAN CAREERS Integration

Status: INTEGRATION BRANCH / PREVIEW ONLY  
Branch: `feature/velai-vasal-demo-integration`  
Base: `main` at `50d7fcf972235dab86552387589391532722922e`

## Non-negotiable design contract

- Treat the uploaded `வேலை வாசல்` HTML as the visual and interaction reference.
- Preserve its layout, typography, colour system, cards, search/filter controls, navigation patterns, dashboards, forms, and responsive behaviour.
- Do not redesign the frontend or replace it with a generic template.
- Connect its existing UI to TAMILAN CAREERS services behind the UI. Keep backend details invisible to visitors.
- Do not overwrite or deploy to `main` during this integration. Use this branch for preview and testing first.

## TAMILAN CAREERS constraints to preserve

- Keep the existing TAMILAN CAREERS brand, domain, canonical URLs, Google Analytics, Search Console/AdSense ownership metadata, robots rules, sitemap files, PWA assets, trust pages, and existing job-detail SEO infrastructure.
- The public homepage remains Government Jobs-focused. Private and International sections remain restricted/hidden from the public homepage and available only through authorized Super Admin workflows unless the owner explicitly changes that rule.
- Preserve existing Supabase project, Auth, RLS, roles, migrations, source registries, scan/review queues, schedules, backup workflows, and existing non-job content.
- Do not delete or truncate production data, database objects, credentials, workflows, or site files as part of the visual integration.
- No live deployment or merge to `main` until preview QA is complete and the owner approves.

## Backend integration map

| Demo capability | Production integration |
|---|---|
| Demo job arrays and in-memory state | Existing TAMILAN CAREERS job tables and approved read/write APIs |
| Seeker / employer sign-in | Supabase Auth; no client-side passwords or hard-coded accounts |
| Admin / Super Admin | Existing role model and server-side authorization; preserve MFA/AAL2 checks for sensitive Super Admin routes |
| Saved jobs / applications / profiles | Authenticated, user-owned records with RLS |
| Employer job posting | Employer identity and verification checks; draft → review → publish workflow |
| Government job automation | Existing official-source registry, scan history, extraction and review queue; never generate or auto-publish fabricated notices |
| Private / International jobs | Keep out of public homepage; Super Admin access and approval only; overseas recruitment licensing/verification required |
| PDF / image uploads | Supabase Storage with private buckets or scoped policies, file validation and size limits |
| SEO / JobPosting | Existing canonical, sitemap and structured-data rules; emit structured data only from verified source-backed fields |
| Notifications / logs | Existing notification and activity infrastructure; report actual delivery/error status |

## Demo-only behaviours that must not reach production

- Random/mock job generation and fake company/source results.
- Browser-only authentication, demo passwords, and UI-only role checks.
- In-memory-only persistence for jobs, users, applications, saved jobs, and settings.
- “Originality” percentages that are not based on a real comparison corpus.
- Automatic publication without an authoritative source and a verification/approval gate.

## Implementation sequence

1. Inventory the uploaded HTML: routes/views, state, forms, event handlers, demo data, and visual tokens.
2. Inventory the current TAMILAN CAREERS frontend and Supabase schema/functions without changing production data.
3. Establish a visual parity preview using the Demo's frontend; add only the minimum TAMILAN CAREERS brand/SEO wiring required.
4. Replace demo state adapters with existing authenticated APIs, keeping the UI intact.
5. Add/adjust database policies or functions only after checking current schema and RLS; never expose service-role/secret keys in browser code.
6. Run syntax, route, responsive, auth/RLS, data persistence, SEO, and regression checks.
7. Review the preview with the owner; only then prepare a separate production merge/deployment.

## Current verified starting point

- TAMILAN CAREERS repository exists and the connected account has push/admin permissions.
- Default branch is `main`; current main head is `50d7fcf972235dab86552387589391532722922e`.
- Existing root contains a live `index.html`, multiple AB preview pages, Supabase integration files, and protected Super Admin pages.
- Existing AB preparation notes explicitly require preview-first, preservation of SEO/Google infrastructure and Supabase operations, and no production deployment before approval.

## QA gate

A task is not marked complete merely because a file was committed. Each UI/API change must be tested. Record pass/fail evidence for:
- Visual parity at mobile and desktop widths.
- Public Government Jobs-only homepage rule.
- Guest vs seeker vs employer vs Admin vs Super Admin permissions.
- Supabase persistence and RLS ownership.
- Official-source verification and no fabricated auto-publishing.
- Job details, expired-job handling, canonical URLs and structured data.
- Existing sitemap, robots, PWA, analytics and trust pages unchanged.
