# AL ISLAH / ProbashLink — latest website working source

Prepared 9 November 2026, Bangladesh time. Start with AI-HANDOFF.md.

## Included state

Full website checkout based on the published 8 November production deployment dpl_4e3T7gDf5QBAM2NKtsXe5NE276Dy, plus eleven approved LOCAL chat cleanup changes11–21. Those ten are NOT published, NOT runtime verified and NOT tested. Their exact scopes and per-step recovery patches are in handoff/chat-changes/. This v5 supersedes earlier exports and includes eleven pending changes.

## Run locally

Use Node.js24 and npm. From this folder:

    npm ci
    cp .env.example .env.local
    npm run dev

Fill the needed credentials privately in your development environment. The blank example is an inventory extracted from source references; optional feature flags and integration settings do not all need enabling. Never put service-role/provider secrets in NEXT_PUBLIC variables. Authenticated pages need a correctly configured existing Supabase project and authorized account; this archive is not an offline business database. Use an isolated development environment before making business writes. Production redirects/auth callback settings may need separate configuration.

No dependencies, build output, real environment files, secret keys, browser sessions, customer database dump, uploaded private documents or remote provider deployment exports are included. `public/` contains the website assets. Next server/API routes are included under src/. External Supabase data, remote Edge Functions, Storage and provider settings are separately hosted.

The included migration is an already-applied incremental change, NOT a full new-database bootstrap. Do not reapply it to the current live database. The production website package has historical npm script references to tests/security, scripts/isolation.mjs and scripts/scan-release-secrets.mjs whose files are not present in this checkout; do not treat those scripts as available verification. Standard npm dev/build/start scripts are present.

No app tests, lint, typecheck, build or deployment were performed while creating this archive. Archive contents were hashed and checked for the packaging exclusions and common embedded-secret patterns; this does not constitute application verification.
