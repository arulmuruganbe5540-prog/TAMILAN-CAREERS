# Job Automation Schedule Plan

Status: proposed only. This document does not create, change, or activate any Supabase Cron job.

## Release boundary

- All schedules below are recommendations for a later, explicitly approved production change.
- Do not apply migrations, deploy Edge Functions, create/update/delete Cron jobs, or change production secrets as part of this plan.
- Keep all automated requests signed with the existing server-side scheduler signing mechanism. Never put the service-role key or signing secret in browser code, repository files, or job payloads.
- Before activation, confirm the exact deployed function version, accepted request body, required secrets, and current Cron inventory from the target Supabase project.
- Start with preview/dry-run behavior wherever supported. Publishing must be enabled only after a separate explicit approval and a successful preview/canary review.


## Read-only production inventory snapshot (29 Nov 2026)

The following values were read from the production `cron.job` and `cron.job_run_details` catalogs. No schedule or run record was changed.

| Live Cron job name | Actual UTC expression | Successful runs in preceding 24h | Failed runs |
|---|---:|---:|---:|
| `scan-government-notices-every-6-hours` | `0 */2 * * *` | 12 | 0 |
| `scan-company-job-sources-every-6-hours` | `15 */6 * * *` | 4 | 0 |
| `analyze-external-job-candidates-every-30m` | `*/5 * * * *` | 288 | 0 |
| `expire-published-jobs-daily` | `35 18 * * *` | 1 | 0 |
| `tc-interview-reminders-15m` | `*/15 * * * *` | 96 | 0 |

All five active jobs had zero failed runs in that 24-hour snapshot. The displayed job names are not authoritative descriptions of their cadence: the Government scanner label says six hours but its expression is every two hours; the external analyzer label says 30 minutes but its expression is every five minutes.

### Audit decisions

- Do not change the analyzer cadence based only on its misleading label. Its 288 successful daily executions indicate the current five-minute load is active; assess queue volume, execution duration, and function resource usage before proposing 30 minutes.
- Do not add a second International scan schedule until the deployed scanner demonstrably accepts and enforces a market-scoped request. The current live inventory shows one shared company-source scanner schedule.
- The existing expiry job runs at 18:35 UTC (00:05 IST). The proposed 18:50 UTC time below is a suggested later alignment, not a correction that has been applied.
- The Government publisher and Private/International publisher are implemented on the development branch but are not part of this live Cron inventory. Their proposed schedules remain inactive until deployment, preview, canary, and explicit release approval.
- The scheduler signing secret name was confirmed to exist in the server-side Vault inventory; its value was not retrieved or exposed. Presence alone does not prove every deployed function has the correct signing configuration.
- This is a point-in-time audit, not a guarantee of future job health. Recheck the inventory and recent run history immediately before any production activation.

## Proposed cadence

Cron expressions below use UTC. India Standard Time is UTC+05:30.

| Workflow | Function | Proposed cadence | Notes |
|---|---|---:|---|
| Government source discovery | `scan-government-notice-sources` | `0 */2 * * *` | Existing observed cadence was every 2 hours. |
| Government PDF/HTML extraction | `extract-government-notice-pdf`, `extract-government-notice-html` | Triggered by the scanner | Keep extraction bounded to the scanner's existing per-run limit; do not add duplicate independent schedules without review. |
| Government notice source-change monitor | `monitor-government-notice-changes` | `30 0,6,12,18 * * *` | Dry-run first; change signals go to review only. |
| Government exam update monitor | `monitor-government-exam-updates` | `45 0,6,12,18 * * *` | Official verified/published updates only; changes remain review signals. |
| Government expiry monitor | `monitor-government-job-expiry` | `50 18 * * *` | 00:20 IST daily; dry-run first. |
| Indian Private source discovery | `scan-external-job-sources` | `15 */6 * * *` | Use only enabled registered sources; keep market separation. |
| International source discovery | `scan-external-job-sources` | `45 */6 * * *` | Only if the deployed function supports a market-scoped invocation; otherwise retain one shared scan and avoid duplicate scans. |
| External candidate analysis | `analyze-external-job-candidates` | `*/30 * * * *` | Existing production observation showed every 5 minutes despite a Cron label saying every 30 minutes. Reconcile actual expression, label, and function load before changing it. |
| Verified Government publisher | `publish-verified-government-notice-reviews` | `*/15 * * * *` | Requires a preview/canary approval first; keep per-run limit at or below 20. |
| Verified Private/International publisher | `publish-verified-external-job-candidates` | `7,22,37,52 * * * *` | **Proposed only; do not activate** until durable external queue pagination is implemented and tested. Then max 20 per run; registered employer-owned sources only. |

## Activation sequence

1. Inventory the production Cron jobs, exact expressions, enabled states, target URLs, and recent execution history. Resolve the known 5-minute versus 30-minute analyzer discrepancy.
2. Confirm all Edge Functions and migrations are deployed through an approved release process. A schedule must never point at an undeployed function.
3. Verify scheduler signing secrets exist server-side and test a signed request against a non-production environment. Reject missing, expired, replayed, or invalid signatures.
4. Enable discovery and extraction first. Monitor source errors, rate limits, robots.txt outcomes, extraction quality, and queue growth.
5. Enable source-change, exam-update, and expiry monitors in dry-run mode. Confirm they do not mutate public job content or verification state.
6. Implement and test the external publisher's durable queue cursor before any scheduled activation. Then run Government and external publisher preview requests. Inspect eligible and blocked counts, source identities, official Apply URLs, duplicate results, country/market, closing dates, and reviewer audit metadata.
7. After explicit release approval, publish a small canary batch. Confirm public listing correctness, market/table separation, Apply destination, idempotent retry, and audit records.
8. Increase to the normal bounded batch only after the canary is reviewed. Keep an immediate pause/disable path for each workflow.

## Safety and operations

- Do not allow overlapping executions of the same publisher. If a run is still active, skip the next tick rather than starting a second publisher.
- Publisher requests must use signed scheduler authentication. Super Admin manual actions require a valid session, the `super_admin` role, and AAL2.
- Government and external publishers default to preview. An explicit publish flag is required for writes.
- Preserve the per-run maximum of 20 published jobs. Do not increase it without load and quality evidence.
- The Government publisher's queue uses a durable keyset cursor ordered by `(verified_at, id)`, version-checked cursor advancement, and a bounded 500-row page. Preview does not advance the cursor.
- **Release blocker — external publisher queue pagination:** the current Edge Function reads only the first 500 `verified` candidates ordered by `reviewed_at`; unlike the Government publisher, it has no durable cursor or page loop. If those first 500 contain blocked candidates, eligible candidates after row 500 can be starved indefinitely. Do not activate the scheduled Private/International publisher until durable keyset pagination (stable timestamp + UUID tie-breaker, version-checked cursor advancement, bounded pages, safe cycle reset) is implemented and covered by PostgreSQL integration tests. Preview must remain read-only and must not advance the cursor.
- Any queue item with missing verification evidence, ambiguous duplicates, invalid dates, uncertain source ownership, or unconfirmed Apply host must remain blocked for review.
- Government source/exam monitors only create review signals. They must not silently rewrite published facts or promote AI-extracted facts to verified facts.
- Candidate applications remain on the official Government or verified employer/ATS destination. The site must not submit applications for candidates.
- Keep Government, Indian Private, and International data pipelines and tables separate.

## Monitoring and pause conditions

Pause the affected workflow and investigate if any of the following occurs:

- Invalid signature, authentication/MFA failure, or unexpected permission error.
- Publisher reports a success count inconsistent with inserted public rows or audit records.
- Duplicate or expired job is published, or an Apply URL points to an unverified/discovery portal.
- Government, Indian Private, or International records appear in the wrong table or market.
- A source changes ownership/domain unexpectedly, violates robots.txt, or returns repeated rate-limit/security errors.
- Queue backlog grows continuously, cursor advancement conflicts repeatedly, or scheduled runs overlap.
- A function starts returning unexpected 4xx/5xx errors or exceeds its agreed execution/resource budget.

## Required release record

Before activation, record the approving person, deployment commit, migration versions, exact Cron expressions, function URLs, secret names (never secret values), preview/canary evidence, rollback steps, and the date/time of activation.
