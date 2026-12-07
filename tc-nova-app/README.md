# TC NOVA Social App — foundation

This is a separate React + TypeScript + Vite application scaffold. It does not replace the existing TAMILAN CAREERS website or the published `tc-nova-demo.html` page.

## Run locally
```bash
npm install
npm run dev
npm run build
```

## Current state
- Responsive social-network shell with familiar three-column desktop and mobile bottom navigation.
- Local demo interactions for feed posting, likes, saved items, and navigation.
- Placeholder screens for Friends, Messages, Notifications, Groups, Pages, Events, Saved, Live, Marketplace, Profile, and Settings.
- No production authentication, messaging, uploads, live streaming, or database writes are enabled yet.

## Planned integration
Evaluate the Apache-2.0 `@agora-sdk/*` client SDK and the AGPL-3.0 Agora server separately before adoption. Agora server is beta and requires a deployable Node service plus PostgreSQL/Supabase-compatible infrastructure; it is not a drop-in static GitHub Pages backend. Do not connect it to the production Supabase project until migrations, resource usage, RLS/permissions, backup, and license implications are reviewed.

Official source repositories:
- https://github.com/agora-oss-org/agora-sdk (Apache-2.0; headless React SDK)
- https://github.com/agora-oss-org/agora-server (AGPL-3.0; beta backend)

The SDK supplies headless hooks, not prebuilt Facebook-like UI. TC NOVA owns the UI and branding. Do not copy Meta/Facebook trademarks, logos, proprietary source, or assets.

## Deployment
This app must be built and hosted as a separate frontend deployment or via a reviewed GitHub Pages build workflow. The existing production website remains untouched by this scaffold.
