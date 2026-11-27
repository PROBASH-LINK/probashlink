# Hybrid Workflow Engine · RESULT (২৮ নভেম্বর ২০২৬, Claude Code)

Branch `claude/hybrid-workflow-engine` (base `origin/main` `b1c416d9`) · checkout `/Users/miraj/probashlink` · অবস্থা: **Local + Preview (sample data)**। Production, GitHub `main`, Vercel, Central database — কিছুই বদলায়নি।

## Completed

| Phase | কী হয়েছে | কোথায় |
|---|---|---|
| 0 | Brief পড়া, production schema read-only যাচাই, এক পাতার design; ৩ লেন্সের adversarial review (২০টা আপত্তি টিকেছে, সবগুলো design/migration-এ ঢোকানো) | `handoff/hybrid-workflow-engine/DESIGN.md` |
| 1 | Migration: `lead_routing.agency` = registry (name, license, logo_url, brand_color, active); `company_config` CHECK → FK; `stage_catalog` (৮ Saudi stage, data হিসেবে); `passports`, `stage_states`, `stage_events` (append-only); `company_actor()` grant-aware (legacy আগে); `board_actor`; `app_provision_agency` (kill switch, reserved id, audit, `s12_lock_agency`, `company_config`); read RPC ×৪ (STABLE), write RPC ×২, backfill dry-run/apply; AL ISLAH bridge দুই দিকে (`passport_list` + `workflow_private.records` trigger, transaction-local marker, write-through শুধু legacy Master / HR-Admin); `orders.engine_passport_id`; rollback SQL | `supabase/migrations/20261128120000_hybrid_workflow_engine.sql`, `supabase/rollbacks/…` |
| 2 | Registry reader + fail-closed contracts; Master route `/admin/workflow`, `/admin/workflow/[company]`, `/admin/workflow/[company]/[stage]` (catalog.ts import করে না); API `/api/admin/workflow-engine` (provision, intake, stage_update, queue, passport); Organizations view-তে "নতুন প্রতিষ্ঠান" form; Workflow card → একটাই board; relay allow-list | `src/lib/workflow-engine/*`, `src/app/admin/workflow/*`, `src/app/api/admin/workflow-engine/route.ts`, `src/components/workflow-engine/*`, `src/app/admin/page.tsx`, `MasterSectionDashboard.tsx`, `scripts/development/relay.mjs` |
| 3 | Board: Master matrix (stage × agency, overdue লাল), agency board (stage সারি, সংখ্যা খুললেই, exception chip), stage queue (status filter, search, এক accent action per status, বাকিগুলো menu-তে, note/date editor, passport history drawer), bilingual, shell token, light/dark, 375px | ঐ |
| — | `npm run dev`-এর `EADDRINUSE 54328` বার্তা: চালু server থাকলে বলে দেয়, relay পড়ে থাকলে lsof/kill দেখায় | `scripts/development/start.mjs` |

## Tested

- `node --test tests/security/hybrid-workflow-engine.test.mjs` — **৮/৮ পাস** (PGlite, in-memory Postgres; Sprint 11–19 fixture chain + production-shaped engine stub): registry seed + FK; catalog + paid-only trigger; provision (Master-only, kill switch, reserved id, idempotent, lead-routing-inert, s12 inherited row, audit, `p_kind`); intake → transition → event (revision, note, paid-stage refusal, idempotent request); order → paid stage (engine passport, takamul failed); isolation (view/edit, cross-agency 42501, legacy HR membership path A-not-B, grant vs legacy precedence in `company_actor`, sign-out, suspended + inactive, append-only); AL ISLAH bridge (backfill dry-run/apply/idempotent, `apply_workflow`-style grant row still syncs, records ledger okala + forward-only, unreadable legacy value commits, write-through once with guard audit, grant-only editor engine-only, legacy HR write-through, linked passport ignores order status).
- `node --test tests/security/workflow-engine-contracts.test.mjs` — **৩/৩ পাস** (sample preview = live contract; tampered answers refused; accent action per status ⊆ DB transition matrix).
- `tests/security/primary-development-relay.test.mjs` — **১১/১১ পাস** (owner-এর terminal-এ; sandbox-এ port bind করা যায় না)।
- পুরো `npm run test:security` (owner-এর terminal, sandbox-এর বাইরে): এই কাজের আগে ১১৩২ test / ১০৭৪ pass / ২৬ fail / ৩২ skipped; পরে ১১৩৫ / ১০৭৬ / ২৭ / ৩২ (`output/hybrid-workflow-engine/security-suite-final.log`)। নতুন একটাই fail ছিল `grand-master-source-merge` (landing page-এর import তালিকার guard; `ProvisionAgencyForm` import যোগ হওয়ায়) — guard-এ ওই import যোগ করে ২২/২২ পাস। বাকি ২৬টা fail আগে থেকেই (login/lead-view/marketing/routing fixture; এই কাজের কোনো ফাইল ছোঁয় না)।
- `npx tsc --noEmit` পরিষ্কার; ESLint নতুন ফাইলে ০ error।
- Browser (localhost:3000, Master session, dark theme + 375px): `/admin/workflow` matrix, `/admin/workflow/alislah` board, `/admin/workflow/alislah/mofa` queue — Start → In progress, history drawer; `/admin?view=companies&scope=all`-এ "New organization" form। সবই **Preview (sample data)**: production-এ engine migration নেই, তাই read RPC `PGRST202` → নমুনা, banner সহ।

## Pending (owner-এর সিদ্ধান্ত/অনুমতি)

1. **Production migration** `20261128120000_hybrid_workflow_engine.sql` (Supabase MCP `apply_migration`, outer begin/commit বাদ; rollback ফাইল আছে)। এর আগে board live data দেখাতে পারে না।
2. **Registry writes switch** (`lead_routing.marketplace_control.registry_writes_enabled`, এখন false): Master governance পেজ থেকে চালু না করলে `app_provision_agency` `REGISTRY_WRITES_DISABLED` দেয় (ইচ্ছাকৃত, বিদ্যমান governance)।
3. **Backfill অনুমোদন** (Phase 4): `app_workflow_backfill_alislah(true)` dry-run report (anomaly তালিকা: অপাঠ্য তারিখ, পার হওয়া schedule, format-বহির্ভূত passport no) owner দেখে "apply" বললে তবেই Active ৫২২ উঠবে।
4. **Master সংজ্ঞা নিশ্চিত করুন:** board/provision-এ Master = Sprint 11 platform master (`app_private.s11_master`), engine-এর `is_master()`/`passport_guard` অপরিবর্তিত; AL ISLAH legacy row-এ write-through শুধু legacy Master বা AL ISLAH HR/Admin। (Brief Phase 1.6 "existing is_master" থেকে এই এক জায়গায় সরা হয়েছে, review-এর যুক্তিতে।)
5. Brief অংশ ৭-এর প্রশ্ন ১–৫: default ধরা হয়েছে (stage ক্রম data, validity NULL, filter দৃশ্যমান, Active ৫২২, data agency অনুযায়ী আলাদা)।
6. **Services (paid order) নতুন agency-র জন্য:** `app_central_service_command`-এর `create` এখনো `<slug>.passport_list` ধরে নেয়; schema প্রস্তুত (`orders.engine_passport_id`), command-এর পরের ধাপ আলাদা item।
7. Phase 5 redirect তালিকা (DESIGN §10): board owner দেখার পরে।
8. Relay allow-list বদলেছে: `npm run dev` একবার restart করলে live mode-এর RPC নাম relay চিনবে (production migration-এর পরে কাজে লাগবে)।
9. `s12_master_agencies`-এ নতুন agency-র নাম `coalesce(display_name,id)` → slug দেখায়; `a.name` যোগ করা পরের ছোট migration।
10. নতুন agency-র staff-এর `s11_actor()` পাস করা `public.app_employee_onboarding_status()`-এর ওপর নির্ভর করে (production-owned body); migration-এর পরে production-এ একজন নতুন-agency staff দিয়ে যাচাই করতে হবে।

## Preview URL (localhost, Master session)

- `http://localhost:3000/admin/workflow` — Master matrix + প্রতিষ্ঠান + নতুন প্রতিষ্ঠান form
- `http://localhost:3000/admin/workflow/alislah` — AL ISLAH board
- `http://localhost:3000/admin/workflow/alislah/mofa` — MOFA & Finger queue (action + history)
- `http://localhost:3000/admin?view=operations` — Workflow card → "একটাই বোর্ড · সব প্রতিষ্ঠান"
- `http://localhost:3000/admin?view=companies&scope=all` — "নতুন প্রতিষ্ঠান" form

Status শব্দ: **Designed** (DESIGN.md) → **Local** (PGlite ৮/৮ + ৩/৩) → **Preview (sample data)** (browser) → Deployed/Delivered **নয়**।
