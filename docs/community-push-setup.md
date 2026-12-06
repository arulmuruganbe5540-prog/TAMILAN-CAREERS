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

Current state: subscription table and service-worker display/click handlers exist; a real sender, VAPID secrets, and real-device delivery tests are still pending.
