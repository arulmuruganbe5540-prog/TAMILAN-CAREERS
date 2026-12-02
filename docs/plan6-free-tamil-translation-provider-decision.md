# Plan 6 — Free Tamil translation provider decision

Updated: 2 December 2026

## Decision

Do not connect LibreTranslate/Argos as the English-to-Tamil provider for Plan 6. The current Argos supported-language overview does not explicitly list Tamil, so Tamil support must not be assumed.

Use AI4Bharat IndicTrans2 as the preferred open-source candidate for an English-to-Tamil draft generator:
- English source code: `eng_Latn`
- Tamil target code: `tam_Taml`
- The project documents support for Tamil among the 22 scheduled Indian languages.
- The IndicTrans2 repository is MIT-licensed. The Hugging Face 200M distilled model card also shows MIT, but requires the model user to accept its access conditions before downloading.
- The 200M distilled checkpoint is the first candidate to benchmark; do not assume it is small enough for Supabase Edge Functions or a browser.

## Safe integration design

1. New eligible Tamil Nadu State Government and Tamil Nadu-located Indian Private job rows continue to create empty Tamil draft records via the Plan 6 queue trigger.
2. A separate, authenticated batch worker may read only eligible unapproved draft rows and their immutable source snapshots.
3. The worker generates a proposed Tamil draft and saves it as `translation_status='draft'`; it must never set `pending_review` or `approved`.
4. Preserve URLs, dates, amounts, vacancy counts, eligibility thresholds, names, and application instructions. Keep source snapshots unchanged.
5. Super Admin must compare the Tamil draft against the official notice, record official-source verification, and explicitly submit/approve.
6. Public pages continue to display approved Tamil translations only. Existing published English source records remain untouched.

## Hosting and cost constraints

- GitHub Pages is static hosting and cannot run a persistent ML inference server.
- Supabase Free/Edge Functions should not host or load the full translation model; model inference is not a suitable Edge Function workload.
- A GitHub-hosted Actions runner could be evaluated for occasional batch processing, but it is ephemeral, not an always-on API. Model download/cache size, execution time, Supabase connectivity, GitHub Actions usage limits, and model access conditions must be tested before adoption.
- A reliable always-on self-hosted inference API requires a computer/server that remains online. Open-source software removes a model/API licence fee; it does not make hosting hardware, electricity, bandwidth, or operations free.
- Do not add a third-party hosted translation endpoint or paid infrastructure without explicit approval.

## Current blockers — do not claim automatic translation is live

- The model download requires acceptance of the Hugging Face access conditions by the account that will use it.
- No translation worker or provider credentials are configured in the repository.
- No representative Tamil Nadu recruitment-notice benchmark has been run.
- No runtime/cost test has been completed on GitHub Actions or any self-hosted machine.

## Acceptance tests before enabling

- Translate a representative set of job titles, long descriptions, qualifications, salary/fee amounts, deadlines, and application instructions.
- Verify all numbers, dates, URLs, official names, and eligibility facts against source notices.
- Confirm Tamil text is natural and does not omit or invent details.
- Confirm failures leave the draft unchanged and never publish.
- Confirm only eligible future Tamil Nadu State Government and Tamil Nadu-located Indian Private jobs are processed.
- Confirm existing source records and already-published content remain unchanged.

## References

- AI4Bharat IndicTrans2 repository: https://github.com/AI4Bharat/IndicTrans2
- IndicTrans2 distilled 200M model card: https://huggingface.co/ai4bharat/indictrans2-en-indic-dist-200M
- LibreTranslate installation: https://docs.libretranslate.com/guides/installation/
- Argos Translate supported languages: https://github.com/argosopentech/argos-translate
