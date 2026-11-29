# TAMILAN CAREERS — Automatic Job Operations

Status: implementation scope approved by the Owner in chat; development branch only.
Production deployment: NOT performed.
This document supersedes older job-automation notes wherever they conflict with the rules below.

## Owner's requested outcome

TAMILAN CAREERS should do the routine work automatically: discover new jobs, extract and verify their facts, prevent duplicates, prepare the public listing and SEO fields, publish eligible new listings, and keep published information current. The three markets must remain isolated:

1. Government Jobs — highest priority; Central Government, Tamil Nadu State Government, every other Indian State and Union Territory.
2. Indian Private Jobs — separate source registry, candidate queue and private_jobs table.
3. International Jobs — separate source registry, candidate queue and international_jobs table.

The candidate must apply themselves. The public Apply button must open the verified official government application page or the verified employer's official careers/ATS application URL. A discovery portal is never substituted for the Apply URL.

## Daily automatic pipeline

For each market independently:

1. Run scheduled source discovery against enabled, registered sources.
2. Respect robots.txt, source terms, rate limits, redirects and source-specific access restrictions. Do not bypass blocks or authentication.
3. Detect recruitment notices/job postings and relevant updates (revised notices, application dates, exam dates, admit cards, results and answer keys).
4. Fetch the original official notice or employer job page; extract facts from the source, including PDF text where available.
5. Verify source ownership/domain, title, employer/recruiting authority, location, job category, qualifications, vacancies, salary, fees, dates and official application destination. Preserve the original source URL and evidence.
6. Normalize the candidate and perform exact URL, notification/reference number and normalized-title duplicate checks against both the candidate queue and the correct published table.
7. Reject expired-at-discovery, duplicate, scam/high-risk, inaccessible, blocked or unverifiable candidates. Keep uncertain records private in the review queue; never guess missing fields.
8. Prepare the public listing, readable summary, SEO title/description, qualification tags, canonical URL and valid structured data from verified facts only.
9. Publish a new record automatically only when every required publication gate below passes. Do not require the Owner to manually copy/paste or publish routine, fully verified jobs.
10. Monitor published records and update only when a newer official source proves a change. Record before/after values and source evidence. Never overwrite a fact with a less reliable source.
11. Keep a run history, per-source last-checked time, discovered/verified/duplicate/held/published/updated/expired counts, errors and Owner alerts. Retries must be idempotent.

## Automatic publication gates

Automatic publication is permitted only for a NEW record and only when all applicable checks pass:

- The source is enabled and registered in the correct market registry.
- The source page/notice is accessible over HTTPS and belongs to the registered official authority/employer domain (or an explicitly verified official ATS destination).
- The original notice/job page was opened and evidence retained; a homepage link or search-result snippet is not sufficient.
- The role is a real current vacancy, not a general careers page, talent pool, expired notice, result, exam update or speculative listing.
- Required facts are supported by the original source. At minimum: title, authority/employer, location/scope, description, eligibility/qualification, application URL, and closing date or an explicitly source-confirmed no-deadline condition. Government-specific notification reference and vacancy count must be captured when stated in the notice.
- The closing date/time is copied exactly from the official source. If the notice does not specify a time, do not invent one.
- The Apply URL is verified as the official application destination and kept separate from the discovery/source URL.
- Duplicate checks complete successfully and find no exact or high-confidence duplicate.
- No high-risk authenticity/scam signal, conflicting source fact, missing required field, parser uncertainty or failed verification exists.
- The correct market and table are selected; no cross-posting is possible.
- The listing is generated from verified source facts, not AI guesses. AI may assist extraction/classification but cannot be the evidence or sole authority for publication.

If any gate fails, keep the candidate private as Needs Review / Verification Failed. Never publish a partial or guessed listing. The Owner can inspect and decide manually.

## Government Jobs — highest-priority rules

- Monitor official Central Government, State Government and Union Territory recruitment portals, departments, commissions, universities, PSUs and official recruitment authorities.
- Discover notices, open official PDFs, extract every material condition and verify the Apply URL.
- Support all-India scope and state/district metadata without mixing Government content into Private or International pages.
- For Tamil Nadu State Government jobs newly discovered from this point forward, generate the public-facing job content in Tamil: title, department, description, vacancies, qualification, age, salary, fee, selection, dates, how to apply, labels and SEO fields. Keep the original English/source text separately and preserve exact official facts and links.
- Existing/past published Tamil Nadu jobs must remain exactly as they are. Do not backfill, translate, retranslate, edit or migrate old job records as part of this rollout. Existing translation rows are out of scope and must not be changed.
- Central Government and other State/UT Government listings remain in English under the current language rules.
- Keep results, admit cards, answer keys and exam-date updates in their own update categories and connect them to the relevant recruitment where possible.

## Indian Private and International Jobs

- Scan employer-owned career sites and permitted trusted job sources; prioritize the employer's own page for evidence.
- Keep Indian Private and International candidates, source registries, review queues, public tables, templates and SEO separate.
- A job-board listing may be used to discover a role, but publication requires employer/official ATS confirmation and the Apply button must use that verified employer/ATS URL.
- Require verified company identity for direct employer-posting workflows. Do not let an unverified employer account publish directly.
- International records must preserve country, location, work authorization/visa facts and currency as stated by the employer; never infer sponsorship or relocation.

## Ongoing updates and expiry

- Recheck active published jobs on a schedule appropriate to source update frequency.
- When an official source changes a deadline, vacancy count, qualification, salary, exam date, notice or application destination, record the new evidence and update only the affected fields.
- Keep a full audit trail of the source URL, fetch time, parser/version, previous value, new value and update result.
- Expire/close jobs only using the official deadline and configured timezone. Do not remove historical records. Keep the public status accurate and stop showing Apply as active after closure.
- Track and surface results, admit cards, answer keys, interview schedules and revised notifications without creating duplicate recruitment records.

## Admin controls and alerts

- English-only Super Admin UI.
- Separate controls for Government, Indian Private and International automation.
- Owner can pause/resume each market and the entire automation.
- Show source health, last successful scan, failed sources, queue backlog, publication gates, recent publications/updates, expiry alerts, duplicate counts, errors and audit history.
- Notify the Owner about critical failures, source access changes, conflicting official dates, suspicious listings, and items held for manual review.
- Automation service credentials stay server-side in Supabase secrets/Vault. Never place service-role keys, HMAC secrets, AI keys or Google credentials in browser code or the public repository.

## Current implementation audit (29 Nov 2026)

Live Supabase inspection found active Edge Functions:
- scan-government-notice-sources
- ingest-government-notices
- extract-government-notice-pdf
- scan-external-job-sources
- analyze-external-job-candidates

Active Cron schedules found:
- Government source scan: every 2 hours (cron expression 0 */2 * * *).
- Indian Private / International source scan: every 6 hours (15 */6 * * *).
- External candidate analysis: every 5 minutes (*/5 * * * *; the current cron job name says every-30m but the actual schedule is 5 minutes).

Important current limitation: the existing Government scanner adds discovery candidates to government_notice_reviews; it does not publish jobs. The current external analyzer records extracted fields and AI-assisted risk review, explicitly sets publication_allowed=false, leaves candidates pending and returns published=0. Source-change and exam-update monitors have now been added to the development branch, but they are not deployed or scheduled. Automatic verified publication, verified field updates, Admin controls/alerts, and end-to-end live monitoring are still NOT implemented. Do not represent the website as fully autonomous.

## Implementation and release sequence

1. Preserve current public records and existing translation rows; do not run translation backfills or modify old jobs.
2. Version the live Edge Function source in this repository and add automated tests before changing deployed functions.
3. Build the verified-field/evidence model and idempotent publisher separately for Government, Indian Private and International tables.
4. Add source-backed update/expiry monitoring and append-only audit history.
5. Add the English-only Super Admin automation status/control view and Owner alerts.
6. Test with disposable fixtures in an isolated Supabase project: duplicates, expired jobs, wrong-domain redirects, robots disallow, missing Apply URL, conflicting dates, Tamil Nadu new-job language routing, market isolation, retries and rollback.
7. Verify the Cron schedules and function logs, then run end-to-end tests.
8. Deploy only after the Owner has reviewed the exact tested release and explicitly approved production deployment.

A branch commit or draft PR is not a production deployment. No live function, Cron schedule, database record, existing job or existing translation is changed by adding this specification.


## Development-branch monitoring components (29 Nov 2026)
- `monitor-government-notice-changes`: dry-run by default; checks active official notices against enabled source domains, robots.txt and bounded HTML retrieval; compares SHA-256 fingerprints. Apply mode stores only monitoring metadata in `government_notices.details.source_monitor`. It does not alter the public notice text or verify changed facts.
- `monitor-government-exam-updates`: dry-run by default; checks only verified, published, official Government exam updates against enabled registered sources. It detects changes to Hall Ticket, Result, Answer Key and exam-date notice pages using SHA-256 fingerprints. A separate service-role-only state table is defined by an additive migration; the migration has not been applied to any database.
- `monitor-government-job-expiry`: dry-run by default; previews expired published jobs and those expiring within 48 hours. Apply mode is explicit and only closes published records whose application deadline has elapsed.
- GitHub Actions type-checks all three monitors and existing PDF/HTML extraction, scanner and verification functions. The latest run for commit `3de5ade8abb5a01d70f263554fa63f9959f4e590` passed.
- No monitor is deployed or scheduled in production. No migration was applied, no live Cron was changed, and no public record was updated.

## Private / International publication gate foundation (29 Nov 2026)
- Added a pure, independently tested gate for external job candidates. It classifies Indian Private and International markets separately, requires an HTTPS job page on the registered source domain, a distinct HTTPS Apply URL, complete structured job evidence, an unexpired role, a completed duplicate check with no match, and a low authenticity-risk signal.
- An Apply URL on a different host is blocked unless an explicit `apply_url_host_verified=true` confirmation is stored. A discovery/job-board URL is not silently reused as the Apply destination.
- The gate also requires explicit stored verification flags for source identity, original job page, employer identity, job facts, eligibility, dates, official Apply URL, duplicate check and authenticity, plus reviewer identity/time. AI and extracted metadata do not satisfy these checks.
- The external candidate analyzer now records the market, gate result and exact blocking reasons for Super Admin review. Its `publication_allowed` value remains false; it does not publish or alter either public jobs table.
- CI now type-checks the external analyzer and runs dedicated private/international gate tests.
- This is development-branch code only. No live Edge Function, database schema, existing candidate, public job, or Cron schedule was changed.



## Proposed automation schedule — not activated

All times below are Asia/Kolkata (IST). This is the proposed target schedule for the next release; it is documentation only. It does not create or modify a Supabase Cron job or GitHub Actions schedule.

| Pipeline | Target cadence | Safe action |
|---|---:|---|
| Government official-source discovery | Every 2 hours | Discover notices and queue evidence; never publish directly |
| Government PDF/HTML extraction | Immediately after discovery, bounded to 5 new notices per scan | Extract source text only; extracted facts remain unverified |
| Government source-change monitor | Every 6 hours | Fingerprint changes and create review signals only |
| Government exam-update monitor | Every 6 hours | Detect changes to verified official updates; create review signals only |
| Government expiry monitor | Daily at 00:20 | Preview expired and 48-hour warnings; closing records requires an explicitly enabled apply mode |
| Indian Private employer-source discovery | Every 6 hours | Discover and queue employer career-page candidates |
| International employer-source discovery | Every 6 hours, offset by 30 minutes | Discover and queue foreign employer career-page candidates |
| External candidate analysis | Every 30 minutes | Extract/classify and calculate gates; never publish |
| Verified Private/International publisher | Every 15 minutes | Publish only verified, gate-passing candidates from approved employer-owned sources; maximum 20 per run |
| Government verified publisher | Not scheduled | Not implemented yet; must be built and tested before any Government auto-publication schedule exists |

### Scheduler safety requirements

- Keep market pipelines separate. A failure or pause in one market must not stop the other two.
- Use one authenticated scheduler entry point per task, signed requests, short timestamp validity, and server-side secrets only. Never put the service-role key or signing secret in GitHub source, browser code, URLs or logs.
- Publisher calls must default to preview mode. A schedule may request publish mode only after the exact function version and its database migration have been deployed and approved.
- Use bounded batches, per-source timeouts, retry backoff and idempotency keys. Do not let blocked or malformed candidates prevent later eligible candidates from being examined.
- Prevent overlapping runs for the same market/task. Record started/finished timestamps, counts, source errors and run outcome in an audit log.
- Start with a monitored canary: one run in preview mode, then a small approved publish batch, then normal cadence only after the owner reviews results.
- Add a global pause and independent Government / Indian Private / International pause controls before enabling recurring publication.
- Do not schedule Government publication until a separate Government publisher, independent SQL-side safety checks, rollback plan and isolated integration tests exist.
- Before activation, reconcile this proposed cadence with the existing production Cron jobs. The current external analyzer was observed running every 5 minutes despite its job label saying every 30 minutes; do not create a duplicate schedule.
- Production activation requires the Owner's explicit approval after reviewing the exact migration, function versions, schedule expressions, secrets setup and rollback steps.

## Verified Private / International auto-publication (branch-only)

- Auto-publication accepts only candidates with database status `verified`, and only from enabled registered employer career sources: `india_company` for Indian Private Jobs and `foreign_company` for International Jobs. Job boards and discovery portals are not auto-publish sources.
- The reviewer must complete all nine stored manual checks, the original official job page must match the registered HTTPS employer domain, the official Apply URL must be HTTPS and its separate host explicitly confirmed when different, structured JobPosting evidence must exist, the independent AI authenticity signal must be Low, duplicate status must be `new_candidate`, and reviewer audit metadata must match the database review record.
- A verified future closing date is required. International listings require a manually entered destination country; India is forced to `India`.
- The publisher inserts into `private_jobs` or `international_jobs` only, sets `status='published'` and `is_admin_managed=true`, keeps `company_id` and `source_id` null unless a separate trusted mapping is introduced, and stores the official employer page separately from the Apply URL.
- The database publisher is atomic and idempotent: job insertion and candidate status update occur in one transaction; retries return the stored publication result. Cross-market duplicate checks run before insertion.
- Edge Function requests default to preview-only. Publishing requires an explicit `publish=true` request plus Super Admin AAL2 or a valid signed scheduler request. No Cron schedule is added by this change.
- No production migration, function deployment, Cron change, merge, or public database write is included in this branch work.
