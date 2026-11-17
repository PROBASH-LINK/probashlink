# PROBASHLINK local development

This is the existing Git checkout renamed from `/Users/miraj/alislah` to `/Users/miraj/probashlink`. The source includes the verified current production baseline and the local repair changes. The release report records whether those changes have been deployed.

## Open and run

```bash
cd /Users/miraj/probashlink
open -a "Visual Studio Code" .
npm run dev
```

Open `http://localhost:3000`. `npm run dev` is pinned to localhost and port 3000. If it reports that this same project is already running, use the existing server. Identify any other listener before stopping it. VS Code F5 uses the local `.vscode/launch.json` configuration. On a fresh installation use `npm ci` first.

## Authentication configuration

The existing application uses Supabase Authentication and its SSR PKCE flow. The local `.env.local` is private, ignored by Git, and retained on disk. Use the intended project's public key, never a service-role or secret key:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<public-publishable-key>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<the-same-public-key-for-legacy-consumers>
APP_ORIGIN=http://localhost:3000
COMPANY_WORKSPACES_ENABLED=true
COMPANY_WORKSPACE_WRITES_ENABLED=false
COMPANY_GROUP_WRITES_ENABLED=false
COMPANY_MESSAGING_WRITES_ENABLED=false
GOOGLE_AUTH_ENABLED=true
GOOGLE_AUTH_REQUIRE_INVITATION=true
```

These are configuration examples, not usable credentials. Keep existing optional integrations private. Restart the development server after changing public environment values. Do not add APP_ENV=isolated or UPGRADE_PREVIEW=true to normal localhost authentication: those flags intentionally select different restricted preview behavior.

Public-key validation rejects placeholders, secret keys and service-role JWTs. Supabase still validates the actual public key and user credentials. Invalid credentials remain rejected; configuration/provider failures no longer claim that the password is wrong. Existing active memberships, roles, organization checks and company boundaries remain required.

## Google sign-in and invitation-only application access

The existing Supabase Google provider is enabled. Its shared signup setting is unchanged: a new Google identity may create an Auth user, but that alone grants no PROBASHLINK membership, company data or Master access. The callback requires a live verified session and an approved active application/company membership. Uninvited or ambiguous accounts are rejected and the new local session is cleared. Existing roles and safe provider-supported account linking remain enforced.

`GOOGLE_AUTH_ENABLED=true` enables the button when the provider is ready. `GOOGLE_AUTH_REQUIRE_INVITATION=true` retains invitation-only application access. Optional `GOOGLE_AUTH_REQUIRE_PRECREATED_ACCOUNT=true` additionally requires the provider to block new Auth-user signup; do not enable it by changing a shared project-wide policy without reviewing other consumers. No global signup setting was changed for this repair.

An approved owner personally completed the localhost Google flow; the Master dashboard, refresh persistence and logout were observed. This does not establish access for a newly requested user until its separate membership/grant and interactive login are verified.

For the current Supabase project:

- Local application origin: `http://localhost:3000`
- App callback / Supabase redirect allowlist: `http://localhost:3000/auth/callback` (already verified)
- Google Cloud OAuth Web Client authorized JavaScript origin, where applicable: `http://localhost:3000`
- Google Cloud authorized redirect URI: `https://qxuxaymcsrjpzjserwzd.supabase.co/auth/v1/callback`
- Google Client ID and Client Secret belong in Supabase Authentication → Providers → Google. This app does not use GOOGLE_CLIENT_SECRET in Next.js, and secrets must never use NEXT_PUBLIC_.
- The existing GOOGLE_API_KEY variable is unrelated to Google account sign-in.
- The existing OAuth flow requests account identity only; no Drive access was added.

Do not recreate the already enabled provider or replace existing credentials unnecessarily. Google Cloud's credential/origin configuration was not independently inspected in this repair.

## Production compatibility

Next.js and eslint-config-next are pinned to 16.4.6; React/react-dom remain 19.2.8. The build uses webpack and keeps TypeScript error checking enabled. Use the final release report for the verified deployment and environment status.

For any separately authorized production release, configure APP_ORIGIN as the deployed HTTPS origin, use that environment's public Supabase URL/key, retain required feature gates, and allow `https://<production-host>/auth/callback` in Supabase. The Google provider callback remains the Supabase `/auth/v1/callback` URL. Never deploy the localhost APP_ORIGIN or copy `.env.local` into source control. The current production source was reconciled from deployment `dpl_J1hRRZJzxPnYP4yaeLb8ir89ACHE`. Other unpublished held work remains outside this release scope.

## Checks

```bash
npm run test:security
npm run typecheck
npm run lint
npm run build
npm run scan:secrets
npm audit --omit=dev
npm audit
```

The completed repair report records actual results. The full-project lint repair reached zero errors; the report records its final warning count. The unused Google speech SDK was removed while direct REST speech functionality was retained. Production dependency audit is clean. The full audit currently reports 14 development-only findings propagated from unpatched picomatch advisory GHSA-fc5q-39xc-vjpf; do not use `npm audit fix --force` or incompatible downgrades to hide them. Re-run the audit because advisories can change.

## Recovery

A verified private checkpoint of all original source, hidden files, Git history and environment files is stored at `/Users/miraj/Documents/Codex/2026-11-17/alislah/work/local-repair-recovery/alislah-before-repair.tar.gz`, with a per-file hash manifest beside it. Only regenerable `node_modules` and `.next` directories were excluded. The archive contains private configuration and must not be published.

The legacy checkout had tracked `.env.local`; this repair removed it from Git's index while keeping the private local file. Its deletion from source control is staged intentionally. Existing Git history and the user's pre-existing changes were retained; no commit or push was performed.
