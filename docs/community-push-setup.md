# Community Web Push setup (not enabled yet)

The Community push UI intentionally stays disabled until a matching VAPID key pair and a server-side sender are configured.

## 1. Generate a VAPID key pair on a trusted computer

Install/use the pinned Web Push CLI without committing generated output:

```bash
npx --yes web-push@4.0.0 generate-vapid-keys
```

Keep the private key secret. Do not paste it into chat, GitHub, source files, browser code, or screenshots. Generate one pair only and retain it for future subscriptions; rotating it invalidates existing browser subscriptions.

## 2. Add server secrets in Supabase Dashboard

Open the TAMILAN CAREERS project, then **Edge Functions → Secrets**. Add these values:

- `TC_VAPID_PUBLIC_KEY` — generated public key
- `TC_VAPID_PRIVATE_KEY` — generated private key (server-side only)
- `TC_VAPID_SUBJECT` — a valid contact such as `mailto:admin@tamilancareers.in`

Save them in the Dashboard. Never add the private key to the repository or SQL migrations.

## 3. Enable the browser subscription

After the matching sender implementation is deployed, configure the same public key in the Community frontend and enable per-device registration. Existing subscriptions must be recreated if the VAPID key changes.

## 4. Verification before launch

- Verify a real Android Chrome subscription.
- Send a generic test alert only; never include private chat text or sensitive account data.
- Verify opt-out removes the endpoint and prevents later delivery.
- Verify HTTP 404/410 endpoints are removed.
- Verify notification preference and community restriction are enforced server-side.
- Keep the feature disabled until all checks pass.

## 5. Background dispatch architecture

The Edge Function `tc-push-dispatch` is deployed and accepts only the existing signed scheduler HMAC. It processes a bounded batch from the private queue, re-checks the member's push opt-in and community restriction, sends generic non-sensitive alerts, removes expired 404/410 subscriptions, and applies bounded retry/backoff, and reclaims queue claims abandoned for more than 15 minutes. The queue is idempotent per notification and stores no notification title/body.

Do not schedule the dispatcher or enable browser subscription until the VAPID secrets above are present and verified as a matching pair. The function fails closed with `provider_not_configured` while any VAPID setting is absent.

## 6. Verification before launch

- Verify a real Android Chrome subscription using the same public key configured in the browser.
- Send a generic test alert only; never include private chat text or sensitive account data.
- Verify opt-out removes the endpoint and prevents later delivery.
- Verify HTTP 404/410 endpoints are removed.
- Verify notification preference and community restriction are enforced server-side.
- Verify retry limits, duplicate prevention and multi-device behavior.
- Keep the feature disabled until all checks pass.

Current state: subscription table, service-worker handlers, private queue and signed-HMAC dispatch Edge Function are deployed. VAPID secrets are not yet verified/configured; frontend subscription is blocked; dispatcher cron is not scheduled; real-device delivery tests remain pending.
