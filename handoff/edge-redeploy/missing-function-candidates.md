# Central Edge Functions deleted 2026-11-22 05:52 Dhaka — candidates for the 18 non-repo slugs

Written 2026-11-22 ~07:10 Dhaka by Claude (Fable 5.1). Search by an Explore agent over
`/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/` (paths below are relative to it) and `/Users/miraj/probashlink`.
NOT deployed. Deploy only on owner approval, after `brctl download` of the chosen folder (most files are iCloud dataless placeholders),
byte-verifying the uploaded bundle, and setting the right verify_jwt (webhooks/workers false, workspace gateways true).

Evidence used:
- `output/master-user-access-20261026/postrelease-edge-verification.json` (verifiedAt 2026-10-25T21:33Z): all 12 whatsapp/messenger/workspace slugs `exactCandidateMatch:true` vs live at that time.
- `output/model-sol-upgrade-20261026/release-manifest.json` + `deploy-final.json` (07:33 local 26 Oct) = AI slugs' last live update time.
- `.private/thawabet-worker-before/` = readback of live `company-whatsapp` on 29 Oct (multi-file: index + reactions/attachments/media/handler).
- Local manifest versions are exactly 10 below the live versions seen before deletion (counter offset, unconfirmed).

| Slug (last live update, local) | Best candidate | Confidence | Note |
|---|---|---|---|
| company-whatsapp (21 Nov 08:11) | `releases/thawabet-calling-current-20261029/supabase/functions/company-whatsapp` (multi-file) | low-med | newest copy 29 Oct; 21 Nov change not on disk |
| mahmuda-whatsapp (21 Nov 08:12) | `releases/thawabet-whatsapp-20261028/supabase/functions/mahmuda-whatsapp` (index+protocol) | low | 27 Oct |
| srp-whatsapp (21 Nov 08:12) | `output/master-user-access-20261026/candidate-supabase-functions/srp-whatsapp` (single) | low | confirmed live 26 Oct only |
| ayman-whatsapp (21 Nov 08:12) | `releases/thawabet-whatsapp-20261028/supabase/functions/ayman-whatsapp` (index+protocol) | low | 28 Oct |
| mahmuda-messenger (26 Oct 03:29) | `output/master-user-access-20261026/candidate-supabase-functions/mahmuda-messenger` (single) | high | exact live match 26 Oct 03:33 |
| srp-messenger (26 Oct 03:29) | same folder `/srp-messenger` (single) | high | same |
| ayman-messenger (26 Oct 03:29) | same folder `/ayman-messenger` (index+comments.ts) | high | same |
| company-ai (26 Oct 07:33) | `output/model-sol-upgrade-20261026/workers-candidate/company-ai` (multi-file) | high | deploy finished 07:33 |
| mahmuda-ai (26 Oct 07:33) | `.../workers-candidate/mahmuda-ai` | high | same |
| srp-ai (26 Oct 07:33) | `.../workers-candidate/srp-ai` | high | same |
| ayman-ai (26 Oct 07:33) | `.../workers-candidate/ayman-ai` (also `releases/*/supabase/ayman-workers/ayman-ai`) | high | same |
| mahmuda-calling (27 Oct 20:17) | `releases/thawabet-whatsapp-20261028/supabase/functions/mahmuda-calling` (index+protocol) | medium | 46 min before last update |
| ayman-calling (28 Oct 01:05) | `releases/thawabet-whatsapp-20261028/supabase/functions/ayman-calling` | medium | 54 min before |
| thawabet-calling (30 Oct 01:28) | `releases/thawabet-calling-current-20261029/supabase/functions/thawabet-calling` | low-med | code 28 Oct 14:03, ~35 h before |
| alislah-calling (27 Oct 02:06) | `releases/alislah-human-calling-20261027/supabase/functions/alislah-calling` | medium | newest of 4 versions |
| master-staff (5 Oct 14:19) | `safe-upgrade/supabase/functions/master-staff` (single, 5,277 B) | medium | only copy |
| thawabet-migration-bridge (5 Oct) | none found | — | no source anywhere local |
| probashlink-review-bootstrap (9 Oct) | none found | — | no source anywhere local |

Not live: `output/probashlink-platform-upgrade-20261116/*-ai-source-candidate.zip` (matches workers-before sizes; mahmuda zip corrupt).
`.private/` holds `.env` files — not opened; secret values stay with the owner.

## Status 2026-11-22 08:45 Dhaka
- DEPLOYED (owner approved "শুধু high"): mahmuda-messenger, srp-messenger (verify_jwt true), ayman-messenger, company-ai, mahmuda-ai, srp-ai, ayman-ai — all v1, via `deploy-high7.sh`; log in `redeploy-log.txt`; per-function SHA256SUMS in the `/tmp/edge-high7.*` work dirs.
- NOT deployed (needs separate approval): company/mahmuda/srp/ayman-whatsapp, mahmuda/ayman/thawabet/alislah-calling, master-staff. No source: thawabet-migration-bridge, probashlink-review-bootstrap.
- Secrets: 22 restored from the owner's saved files + public ids (`secrets-names-after.txt`); remaining names listed in the worklist entry of 08:45.

## Receive-only webhook verification 2026-11-22 08:30 Dhaka (synthetic, no Meta subscription, no live send)
Transport (secret not needed): GET right verify token 200 + challenge echo · wrong token 403 · POST unsigned 401 · bad HMAC 401 · malformed signature header 401 · PUT 405.
DB path via `official_meta_accept` (service role): message stored once (duplicate delivery → still 1 row) · `official_meta_triage` listed it · `official_meta_resolve_triage` bound it to open inquiry 11 (mahmuda, staff 2) → thread + `official_meta_revision` row (realtime) · next message from the same peer auto-bound to the thread · triage empty afterwards.
Authorization (simulated real sessions in rolled-back transactions): assigned mahmuda staff 2 → 2 inbox rows + revision visible · other mahmuda staff 1 → 0 rows, revision hidden · alislah staff → 0 rows for mahmuda and alislah, triage RPC not executable · anon → permission denied on the RPC · direct lead_routing table read → permission denied.
Cleanup: synthetic event/thread/triage_audit/revision rows deleted; counts back to 0; inquiry 11 unchanged.
Not exercised: signed POST end-to-end (needs the App Secret locally to sign; owner must append OFFICIAL_META_APP_SECRET to ~/Desktop/central-secrets-restore.env from a real terminal, then run `official-meta-synthetic-test.sh`).

## Meta webhook live 2026-11-22 08:40 Dhaka
Callback URL set in Meta App 1712145657110928 (WhatsApp use case, Step 2); owner pasted verify token; Verify and save → Meta GET 200 (02:33:49Z). Auto-subscribed fields incl. `messages` v27.0 (live intake ON, receive-only; calls filtered by ENABLED_CHANNELS=whatsapp). Meta "Test" sample → signed POST 200 (02:35:16Z), not stored (sample phone id outside allowlist, expected). Sending still disabled.

## Real inbound WhatsApp proven 2026-11-22 08:52 Dhaka
Blocker was the WABA-level "Subscribe webhooks" switch (OFF) on Meta Step 2 → Register your WhatsApp phone number; switched ON 08:47. Owner's "Test 2" from a personal phone → Meta-signed POST 200 (02:41:56Z) → official_meta_event id 4 (whatsapp / 1495328603655136 / message / thread NULL = triage). Receive-only path works end to end; row kept.
