# Hybrid Workflow Engine · DESIGN

২৮ নভেম্বর ২০২৬ · Claude Code · branch `claude/hybrid-workflow-engine` · অবস্থা: **Designed** (এই document-এর ভিত্তিতে এখনো কোনো migration apply হয়নি, production অপরিবর্তিত)

সব তথ্য production Central (`qxuxaymcsrjpzjserwzd`) থেকে read-only query আর repo-র code পড়ে যাচাই করা। Brief: `handoff/hybrid-workflow-engine/README.md`।

## ১. এক নজরে সিদ্ধান্ত

| # | প্রশ্ন | সিদ্ধান্ত | কেন |
|---|---|---|---|
| R | Registry কোন table | **`lead_routing.agency`** (বিদ্যমান) বাড়ানো হবে: `name, license, logo_url, brand_color, active, created_at, created_by` | এটাই এখন ৩০+ FK-এর agency identity: `app_private.s11_agency_grants`, `s12_agency_access`, `s14_invitations`, `s18_tasks`, `s19_saudi_services`, `bkash_payments`, `lead_routing.staff`… `s11_set_agency_grant` agency-র অস্তিত্ব এখানেই যাচাই করে, `s12_lock_agency` এখান থেকেই access row বানায়। নতুন table বানালে দুই registry হতো |
| C | `company_config.company`-র ৫ নামের CHECK | বাদ, **FK → `lead_routing.agency(id)`** | একটাই CHECK পুরো engine আটকে রেখেছে (`orders`, `rates` এতে FK) |
| K | Service/stage catalog | নতুন **`central_services_private.stage_catalog`** (key PK, label_bn, label_en, position, kind `paid_service`/`processing`, country, validity_days, stuck_after_days, active)। `orders.service`, `rates.service`-এর CHECK → FK catalog(key) | ক্রম আর মেয়াদ data হিসেবে; MOFA/VISA/Ticket এখন engine-এ ঢুকতে পারবে |
| S | Stage-এর অবস্থা | নতুন **`central_services_private.passports`** (agency-র candidate), **`stage_states`** (এক row প্রতি agency+passport+stage), **`stage_events`** (append-only) | `orders` টাকার layer: ৪০+ payment constraint, fee ছাড়া stage (MOFA, Police, Ticket) ওতে ঢুকলে constraint শিথিল করতে হয়। `workflow_private.records` AL ISLAH-only CHECK আর `public.passport_list` FK-এ বাঁধা, medical payment trigger-এ যুক্ত। তাই আলাদা state+event; `orders` থেকে paid stage-এর status trigger-এ আসবে |
| P | `provision_agency` | **`public.app_provision_agency`** Master-only, এক transaction, idempotent, **বিদ্যমান registry governance-এর ভেতরে**: `lead_routing.marketplace_control.registry_writes_enabled` kill switch (production-এ এখন false; Master-এর governance পেজ থেকে চালু করতে হয়), reserved slug (`all,new,demo,master,central`), `lock table lead_routing.agency`, `marketplace_registry_audit` row — `app_register_marketplace_agency`-র নিয়মগুলোই। তারপর registry row (approved=false, receiving=false), `app_private.s12_lock_agency` (revision 0 inherited active), `company_config` (feature on, enforcement/dispatch off)। **`marketplace_profile` লেখে না** (kind অনুমান করতে হতো), rate লেখে না | Lead allocation শুধু `approved and receiving and connection_verified_until>now()` দেখে (migrations `202611180002`, `20261119090100`, `20261121000200`), তাই নতুন agency lead পাবে না; marketplace-এ আসে না |
| A | Authorization | Master = **একটাই সংজ্ঞা** `app_private.s11_master(app_private.s11_actor())` (Sprint 12–19-এর platform master)। Agency staff = `public.s11_access_context()`-এর (suspended/delegation-filtered wrapper) active grant: `passport.view` পড়া, `passport.edit` লেখা; নইলে legacy `legacy_company_actor()` (production `company_actor` body)। **`company_actor()` নিজেও grant পথ শেখে** (`passport.edit` → role `Admin`), তাই নতুন agency-র staff বিদ্যমান service RPC-তেও ঢোকে | নতুন agency-র staff শুধু s11 grant দিয়েই ঢুকবে; `app_my_<agency>_access` নামের RPC লাগবে না। Engine-এর `is_master()`/`passport_guard` অপরিবর্তিত (legacy master) |
| B | AL ISLAH bridge | দুই দিকেই: board → `stage_states`; **write-through শুধু Master বা AL ISLAH legacy membership (HR/Admin) হলে**, transaction-local marker `central_services.bridge_passport` সহ; `passport_list` আর `workflow_private.records` → trigger → `stage_states` event (`source='legacy'`), marker থাকলে চুপ। Backfill আলাদা Master RPC, dry-run আগে | পুরোনো পেজ Phase 5 পর্যন্ত চলবে। `workflow_grants`-কে marker ধরলে বিদ্যমান `apply_workflow` command-এর লেখা bridge-এ পৌঁছাত না, তাই নিজস্ব marker |

## ২. Registry

- `lead_routing.agency`: `id` (slug, যেমন `alislah`) PK থাকছে; নতুন column `name text`, `license text`, `logo_url text`, `brand_color text` (`#RRGGBB`), `active boolean not null default true`, `created_at`, `created_by`। Seed: `name`/`license` ← `lead_routing.marketplace_profile.display_name/registration` (AL ISLAH INTERNATIONAL RL-1628, SRP INTERNATIONAL RL-33, THAWABET RECRUITING AGENCY RL-1439, MAHMUDA GLOBAL, FLY AYMAN; শেষ দুটোর license নেই, অনুমান নয়)।
- `position` UNIQUE: provision-এ `max+1`। `approved`, `receiving`, `connection_verified_until` অপরিবর্তিত থাকে (false/false/null) → lead routing-এ নিষ্ক্রিয়।
- Registry reader (`src/lib/workflow-engine/registry.ts`, server-only): RPC `app_workflow_registry()` → Master সব agency, staff নিজেরটা। Engine route, hub card আর board এখান থেকে তালিকা নেবে; `centralCompanies` / `Object.values(companies)` থেকে নয়। `src/lib/companies/catalog.ts` থাকছে (পুরোনো module ব্যবহার করে)।
- Logo না থাকলে নামের আদ্যক্ষর; রং না থাকলে token `--purple`।

## ৩. Catalog আর stage model

**`stage_catalog` seed (Saudi Arabia, এখনকার live accordion-এর ক্রমে):**

| position | key | বাংলা | English | kind | passport_list উৎস |
|---|---|---|---|---|---|
| 1 | `medical` | মেডিকেল | Medical | paid_service | `medical_status`, `medical_date` |
| 2 | `takamul` | তাকামুল | Takamol | paid_service | `takamol_status`, `takamol_progress` |
| 3 | `police` | পুলিশ ক্লিয়ারেন্স | Police Clearance | processing | `police_status` |
| 4 | `mofa` | মোফা ও ফিঙ্গার | MOFA & Finger | processing | `mofa_status` (`SCHEDULED\|date`, `DONE`) |
| 5 | `okala` | ওকালা | OKALA | processing | কোনো column নেই; `workflow_private.records(stage='okala')` |
| 6 | `visa` | ভিসা | Visa | processing | `visa_status`, `visa_issued_date`, `tasheer_status`, `visa_submission_status` |
| 7 | `manpower` | ম্যানপাওয়ার (BMET) | Manpower (BMET) | paid_service | `bmet_status`, `bmet_training_status`, `bmet_progress` |
| 8 | `ticket` | ফ্লাইট / টিকিট | Flight / Ticket | processing | `ticket_status`, `flight_date` |

Key গুলো `orders.service`-এর বিদ্যমান মান (`medical`, `takamul`, `manpower`) মেলে, তাই data না বদলে CHECK → FK হয়। `validity_days` সব NULL (brief প্রশ্ন ২, default), `stuck_after_days` NULL (exception বন্ধ; Master পরে data হিসেবে বসাবে)। `country` column আছে, এখন শুধু `Saudi Arabia`।

**Tables (সব `central_services_private`, additive):**

- `passports`: `id uuid`, `company` FK registry, `passport_no` (`^[A-Z0-9-]{4,24}$`, `orders`-এর নিয়ম), `candidate_name`, `country`, `staff_name`, `legacy_passport_id bigint` (AL ISLAH: `public.passport_list.id`), `created_by`, `created_at`, `revision`। UNIQUE `(company, passport_no)`, UNIQUE `(company, legacy_passport_id)`।
- `stage_states`: `id`, `company`, `passport_id`, `stage` FK catalog, `status` ∈ `pending | scheduled | in_progress | done | failed | not_applicable`, `scheduled_for date` (`scheduled` হলে বাধ্যতামূলক), `status_since`, `note`, `order_id` (paid stage-এর চলতি order), `revision`, `updated_by`, `updated_at`। UNIQUE `(company, passport_id, stage)`; index `(company, stage, status)`।
- `stage_events`: `id`, `state_id`, `company`, `passport_id`, `stage`, `previous_status`, `status`, `previous_scheduled_for`, `scheduled_for`, `note`, `actor`, `source` ∈ `intake | board | order | legacy | backfill | provision`, `at`। UPDATE/DELETE trigger `AUDIT_APPEND_ONLY` (engine-এর `immutable_audit()` ধাঁচ)।
- Passport intake-এ catalog-এর সব active stage `pending` হিসেবে তৈরি হয়; যেকোনো stage per passport `not_applicable` করা যায় (brief প্রশ্ন ১, default)।
- Paid stage: **precedence rule** — passport-এ `legacy_passport_id` থাকলে (AL ISLAH) `passport_list`/`workflow_private.records`-ই medical, takamul, manpower-এর সত্য; `orders` trigger শুধু `order_id` জুড়ে দেয়। Legacy link না থাকলে (বাকি agency) `orders.work_state` থেকে status আসে (`waiting→pending`, `in_progress→in_progress`, `completed→done`, `takamul_result='failed'→failed`, `source='order'`)। Board থেকে paid stage-এ হাত দিলে queue বিদ্যমান `app_central_service_command` (`start_work`, `complete_work`, `submit_fee`…) ডাকে; দ্বিতীয় কোনো write path নেই। AL ISLAH-এর Medical/Takamol queue Batch 03 (`medical_payments_private`) আর `takamol_private` job-এ link দেয়, engine order খোলে না। Rate না থাকলে board-এ "rate ঠিক করা হয়নি" (Master-এর বিদ্যমান `save_rate` command, production-এ আছে)।
- **জানা ফাঁক (Services, নতুন agency):** `app_central_service_command`-এর `create` এখনো `<slug>.passport_list` schema ধরে নেয় আর non-medical order-এ bigint `passport_id` চায় (`orders_check5`); তাই ষষ্ঠ agency rate/config পায়, board/stage পায়, কিন্তু paid order খুলতে command RPC-র পরের ধাপ লাগবে (`orders.engine_passport_id uuid` + `create`-এর schema ধারণা তোলা)। এই migration-এ নয়; worklist-এ আলাদা item।
- Processing stage: `app_workflow_stage_update` সরাসরি state বদলায়, event লেখে, AL ISLAH হলে bridge চালায়।

## ৪. RPC (সব `public.app_*`, SECURITY DEFINER, `set search_path=''`, `revoke from public, anon`, `grant to authenticated`; brief-এর advisor warning এড়াতে)

| RPC | কে | কাজ |
|---|---|---|
| `app_workflow_registry()` STABLE | সবাই (scope অনুযায়ী) | agency তালিকা + প্রতিটার stage count সারসংক্ষেপ |
| `app_workflow_board_read(p_company, p_payload)` STABLE | Master `all`/agency; staff নিজের | catalog, agency, প্রতি stage-এর সংখ্যা, exception count (overdue / expiring / stuck) |
| `app_workflow_queue_read(p_company, p_stage, p_payload)` STABLE | ঐ | এক stage-এর queue, cursor pagination, filter দৃশ্যমান (brief প্রশ্ন ৩) |
| `app_workflow_passport_read(p_company, p_passport)` STABLE | ঐ | এক passport-এর সব stage + history |
| `app_workflow_passport_intake(p_company, p_payload, p_request)` | `passport.edit` / Master | candidate + stage rows; idempotent `p_request` |
| `app_workflow_stage_update(p_company, p_passport, p_stage, p_expected_revision, p_status, p_scheduled_for, p_note, p_request)` | ঐ | processing stage-এর transition, event, bridge |
| `app_provision_agency(p_slug, p_name, p_license, p_logo_url, p_brand_color, p_request)` | Master | অংশ ১ P |
| `app_workflow_backfill_alislah(p_dry_run)` | Master | Phase 4; dry-run report → owner-এর অনুমতি → apply |

Read RPC STABLE রাখা জরুরি: macOS-এ `npm run dev` production-এ read-only loopback relay দিয়ে যায় (`scripts/development/relay.mjs`-এর `rpcArgs` allow-list; PostgREST GET read-only transaction)। নতুন read RPC-র নাম আর argument ওই allow-list-এ যোগ হবে। Write RPC preview থেকে চলবে না (ইচ্ছাকৃত); সেগুলো PGlite test-এ (অংশ ৭) প্রমাণ হবে।

## ৫. Authorization

- `central_services_private.board_actor(p_company)` → `{userId, company, role, master, canEdit, source}` (`source` ∈ `master | grant | legacy`)। ক্রম: (১) Master? `app_private.s11_master(app_private.s11_actor())`; (২) agency `active=false` বা `s12_agency_access.state='suspended'` → `COMPANY_SUSPENDED`; (৩) `public.s11_access_context()`-এর `grants[]`-এ `agencyId=p_company`: `passport.view` → পড়া, `passport.edit` → লেখা (Sprint 19-এর key-ই); (৪) নইলে `legacy_company_actor(p_company)` (AL ISLAH membership, ৪ agency-র `app_my_*`), role `HR/Admin` লিখতে পারে, `Staff` পড়ে। ব্যর্থ হলে `COMPANY_ACCESS_DENIED` (42501)।
- `central_services_private.company_actor(p_company)` (বিদ্যমান service RPC-গুলোর actor) replace: আগে s11 `passport.edit` grant → `{role:'Admin', source:'grant'}`, নইলে পুরোনো body (`legacy_company_actor`)। `passport.view`-only grant service RPC-তে ঢোকে না (board পড়ে)। পাঁচ agency-র আজকের access অপরিবর্তিত।
- প্রতিটি RPC `p_company` দিয়ে filter করে; Master ছাড়া `all` নেই। Suspended agency (`s12_agency_access.state='suspended'`) বা `active=false` registry → staff-এর পড়া-লেখা বন্ধ, Master দেখতে পারে।
- Isolation test: agency A-র grant দিয়ে B-র board/queue/update/intake সব 42501; Master সব; sign-in ছাড়া কিছু নেই।

## ৬. AL ISLAH bridge

**Board → legacy (write-through):** `app_workflow_stage_update`-এ `company='alislah'`, `legacy_passport_id` আছে, stage processing, **আর actor Master বা AL ISLAH legacy membership** (`source in ('master','legacy')`) হলে একই transaction-এ: `set_config('central_services.bridge_passport', <id>, true)` marker, `workflow_grants` row (guard-compat), `update public.passport_list`। শুধু s11 grant-ধারী (AL ISLAH-এর member নন) engine state বদলান, legacy row নয় (`legacySynced:false`) — আজ তাঁরা ওই row লিখতেই পারেন না, তাই কোনো regression নেই; AL ISLAH-এর staff নিজেদের membership দিয়েই ঢোকেন। Legacy value পুরোনো পেজের ফরম্যাটে: MOFA `scheduled` → `mofa_status` **এবং** `tasheer_status` = `SCHEDULED|<YYYY-MM-DD>T12:00:00` (legacy পেজ দুটোতেই একই text লেখে), `done` → দুটোই `DONE`; Police `done` → `YES`; Visa `done` → `visa_status DONE` (+`visa_issued_date`), visa-র `scheduled`/`in_progress` legacy-তে লেখা হয় না (কোনো column নেই); Ticket `done` → `ticket_status ISSUE`। **`flight_date` bridge লেখে না**: `alislah_ksa_private.passport_guard` (KSA module) ওই column পাহারা দেয় (`USE_MASTER_KSA_WORK`)। Paid stage bridge লেখে না। `enforcement_enabled` এখন ৫টাতেই false, তাই `central_services_private.passport_guard` পথ ছাড়ে। **`passport_guard` বদলানো যাবে না আর AL ISLAH-এ enforcement চালু করা যাবে না:** `app_private.s15_operations_ready()` guard-এর md5 pin করে আর `enforcement_enabled is false` দাবি করে (migration `20261123212403`), নইলে Operations staff-এর s15 writer নিঃশব্দে বন্ধ হয়। `app_private.guard_workspace_write` SECURITY DEFINER context-এ (`current_user=postgres`) প্রযোজ্য নয়, আর সে শুধু টাকার column দেখে।

**Legacy → board:** (ক) trigger `zzzz_hybrid_workflow_legacy_sync` `AFTER UPDATE OF <stage columns> ON public.passport_list` → `legacy_passport_sync()`: linked passport থাকলে mapping দিয়ে status বের করে, বদলালে `set_stage(source='legacy')`; marker থাকলে (board-এর নিজের লেখা) কিছু করে না; `apply_workflow` command-সহ অন্য সব writer sync হয়। (খ) trigger `zzzz_hybrid_workflow_records_sync` `AFTER INSERT OR UPDATE OF status ON workflow_private.records` → `records_stage_sync()`: OKALA-র একমাত্র live উৎস (কোনো column নেই), অন্য stage-এ শুধু সামনে `done`-এ নেয়; `takamol`→`takamul`। দুটো trigger-ই `exception when others` → engine audit-এ `legacy_sync_failed` লিখে `return new` — পুরোনো পেজের save কখনো আটকাবে না (test: অপাঠ্য তারিখের row-ও commit হয়)।

**Mapping — এক শব্দভাণ্ডার (`legacy_value_status`), legacy পেজ যা লেখে তার union (`useWorkflowLogic`, `workflow-fields`):** `''/PENDING/NOT UPDATE/UNRECORDED/SEND TO OFFICE` → pending · `SCHEDULED|date` → scheduled (date আলাদা; অপাঠ্য হলে in_progress + note) · `DONE…/COMPLETE/YES/ISSUE/FIT/UPDATED/PASSED…` → done · `FAILED…/UNFIT/REJECTED` → failed · `NON-TAKAMOL…` → not_applicable · অন্য সব (`PROCESSING, SUBMITTED, BOOKING, IN-PROGRESS, UNDER REVIEW`, trade নাম) → in_progress। Stage অনুযায়ী column (Active ৫২২-এর মান থেকে যাচাই; Phase 4-এ owner অনুমোদন করবেন):

| stage | legacy column → নিয়ম |
|---|---|
| medical | `medical_status`; done না হলে `scheduled_for` ← `medical_date` |
| takamul | `takamol_status`; trade নাম (`WAREHOUSE WORKER` 106, `LOAD-UNLOAD WORKER` 98, …) → in_progress, trade `note`-এ; `FAILED (RETRY REQUIRED)` → failed |
| police | `police_status` (`YES` → done) |
| mofa | `mofa_status` **অথবা** `tasheer_status` (Tasheer = MOFA fingerprint appointment; legacy পেজ একই `SCHEDULED|…` দুটোতেই লেখে): যেকোনোটা done → done, যেকোনোটা scheduled → scheduled |
| okala | `workflow_private.records(stage='okala')`: Pending→pending, Processing→in_progress, Done→done; না থাকলে pending |
| visa | `visa_status='DONE'` → done (`visa_issued_date`) · `visa_submission_status in ('MOFA DONE','ISSUE VISA')` → in_progress · নইলে pending (tasheer এখানে নয়) |
| manpower | `bmet_status` done · `bmet_training_status='DONE'` / `bmet_progress in ('Processing','Complete')` → in_progress |
| ticket | `ticket_status` (`ISSUE` → done, `flight_date` তারিখ হিসেবে) |

Data সমস্যা report-এ: ভুল সাল `SCHEDULED|202266-07-12` (tasheer_status, ১টা), পার হওয়া `SCHEDULED` তারিখ, trade-নাম মেশানো `takamol_status`। Passport তালিকা git-এ যাবে না।

## ৭. Phase 1-এর যাচাই (অবস্থা: **Local**, ২৮ নভেম্বর)

- Migration: `supabase/migrations/20261128120000_hybrid_workflow_engine.sql`; rollback: `supabase/rollbacks/20261128120000_hybrid_workflow_engine.sql`। Production-এ apply হয়নি।
- Repo-তে `central_services_private.orders/rates/company_config`-এর CREATE নেই; তাই `tests/fixtures/central-services-engine.sql` production-এর constraint আর helper (`is_master`, `company_actor`, `gate`, `field_action`, `check_keys`, `immutable_audit`) এর ছাঁচে stub বানায়, `tests/fixtures/hybrid-workflow-engine.mjs` সেটা `seedSprint19` চেইনের ওপর বসিয়ে migration চালায় — সব `@electric-sql/pglite`-এ, Docker/CLI লাগে না (এই Mac-এ `psql`, `docker`, `supabase` কোনোটাই নেই)। Fixture-এর master = Sprint 11 master; legacy `company_actor` পথ fixture-এ বন্ধ, তাই পাস করা সব test নতুন agency-র পথ (s11 grant) দিয়েই পাস করে।
- `tests/security/hybrid-workflow-engine.test.mjs` (৮/৮ পাস): registry seed + FK; catalog ক্রম আর paid-only trigger; provision Master-only/idempotent/lead-routing-inert + নতুন agency-তে সাথে সাথে intake; intake→transition→event চেইন (revision, note, paid-stage refusal, idempotent request); order → paid stage; isolation (view/edit, cross-agency 42501, sign-out, deactivated agency, append-only); AL ISLAH bridge (backfill dry-run/apply/idempotent, legacy trigger, board→legacy এক event)।
- Order নিজেকে stage-এ যুক্ত করলে (status অপরিবর্তিত) history-তে entry হয় না, শুধু `order_id` বসে।

### ৭.০ Migration অবস্থা: **APPLIED to Central** (২৮ নভেম্বর ~০৭:০৫, ledger `20261128000645 hybrid_workflow_engine`, owner-এর অনুমতিতে) — যাচাই ও dry-run সংখ্যা `RESULT.md`-এ। Backfill apply হয়নি (Phase 4, board-এর প্যানেল থেকে)।

### ৭.১ Phase 2–3 অবস্থা (২৮ নভেম্বর): **Local + Preview (sample data)**; relay restart-এর পরে live

- Contracts (`src/lib/workflow-engine/contracts.ts`) প্রতিটি RPC উত্তর fail-closed যাচাই করে; `tests/security/workflow-engine-contracts.test.mjs` ৩/৩।
- Server reader (`src/lib/workflow-engine/server.ts`): `requireMasterOwner` → `actor.supabase.rpc(...)`; `PGRST202` (RPC নেই) বা dev relay-র `LOCAL_*` refusal + non-Vercel non-production হলে নমুনা (`sample-data.ts`), banner সহ; Vercel-এ কখনো নমুনা নয়, বদলে empty-state + retry।
- Route: `/admin/workflow`, `/admin/workflow/[company]`, `/admin/workflow/[company]/[stage]` (Master shell, `embeddedPage`); API `/api/admin/workflow-engine` (GET queue/passport, POST provision/intake/stage_update; same-origin + Master guard; DB আবার যাচাই করে)।
- UI: `WorkflowMatrix`, `AgencyBoard`, `StageQueue`, `ProvisionAgencyForm`, `AgencyMark` (logo/রং/আদ্যক্ষর fallback); token শুধু shell-এর (`--surface/--soft/--line/--ink/--muted/--purple/--red/--amber/--green`), radius 6/8/999, type 10–38, `t(bn,en)`, emoji নেই, প্রতি queue row একটাই accent action।
- Workflow card (`MasterSectionDashboard.catalog`, operations view) এখন একটাই destination `/admin/workflow`; Organizations view (`companies`, scope all)-এ `ProvisionAgencyForm`।
- Relay allow-list (`scripts/development/relay.mjs rpcArgs`): চারটা read RPC; `p_payload` JSON-text হিসেবে যায় (`central_services_private.payload_object`), `npm run dev` restart-এর পরে কার্যকর।

## ৮. অংশ ৩.৩-এর table-গুলোর ভূমিকা

| Table | ভূমিকা এই design-এ |
|---|---|
| `central_services_private.orders/rates/company_config` | Engine-এর টাকা, document, delivery layer; থাকছে, CHECK → FK |
| `workflow_private.records` + `audit` (127 row, alislah) | Live Workflow accordion-এর data (`app_workflow_records/update/add`)। এ কারণেই Medical-এ ৬ (records-এ থাকা, FIT নয়, takamol job নেই) বনাম DB-তে ৬৯ Pending — brief প্রশ্ন ৩-এর উত্তর। Phase 5 পর্যন্ত চলে; backfill-এ okala/manpower status এখান থেকে event হিসেবে উঠবে |
| `medical_payments_private.payments` (44) | Batch 03 Medical-এর fee ব্যবস্থা; `workflow_private.records(medical)` এটাই তৈরি করে। অপরিবর্তিত; board link দেবে |
| `takamol_private.payments/jobs` (31) | Medical FIT-এ auto Takamol job; অপরিবর্তিত; `takamul` stage-এর note/link |
| `paid_services_private.requests` (3) | Engine-এর আগের সংস্করণ; freeze, পড়ার জন্য থাকে |
| `app_private.s19_saudi_*` (0 row, Sprint 19) | Saudi Hub price book/service order ledger (agency-generic, `lead_routing.agency` FK)। এই কাজে ছোঁয়া হবে না; `rates`-এর সাথে একীকরণ পরের সিদ্ধান্ত |
| `processing_private.passports` (1, alislah CHECK, uuid) | OKALA/Manpower/Visa document module-এর passport; engine-এর identity নয় |
| `app_private.operations_passport_requests` / `operations_work_audit` (45/45) | Operations staff-এর s15 write log; অপরিবর্তিত, bridge-এর পাশে চলবে |
| `mofa_private`, `police_clearance_private`, `medical_check_private`, `alislah_visa_supplier_private`, `alislah_ksa_private` `.requests` | Module-ভিত্তিক idempotency log; অপরিবর্তিত |
| `public.passport_list` | AL ISLAH-এর পুরোনো পেজের সত্য, Phase 5 পর্যন্ত; bridge দুই দিকেই sync |

## ৯. App আর board (Phase 2–3)

- ঢোকার পথ: live landing-এর Workflow card (`src/lib/master-dashboard/control-center.ts`-এর `workflow` entry) → **নিজস্ব registry-validated route**: `/admin/workflow` (Master matrix: সারিতে stage, কলামে agency, agency selector), `/admin/workflow/[company]` (এক agency-র board: stage সারি, সংখ্যা পেজ খুললেই, লাল exception), `/admin/workflow/[company]/[stage]` (queue; update শুধু এখানে), passport-এ history। Card-এর নিচে agency-র লম্বা তালিকা থাকবে না। `/admin/companies/[company]/workflow` (`MasterWorkflowWorkspace`, Work/Visa Expense tab, `?tab=work` link) Phase 5 পর্যন্ত অপরিবর্তিত; redirect-এ `tab=` ledger-এ যাবে। নতুন route `catalog.ts`/`masterModules` import করে না (`isCompanyId`, `requireCompanyAccess`, `companyServices` — চারটা catalog-bound gate এড়ায়)।
- Queue row-এর একটাই accent action status অনুযায়ী: pending → "Schedule / Start", scheduled → "Mark done", in_progress → "Mark done", failed → "Retry", done/not_applicable → menu থেকে reopen (note বাধ্যতামূলক)। Transition matrix DB-তে (`stage_transition_allowed`)।
- `[company]` যাচাই registry দিয়ে; Master-এর **একটাই Organization form** `app_provision_agency` ডাকে (`AgencyIntake` → `app_register_marketplace_agency` আর unapplied `20261126140000` organization_lifecycle এই কাজে ব্যবহার হবে না); সফল হলে redeploy ছাড়াই board-এ আসে। Services-এর Next layer (`centralServiceSession`, `centralCompany`, `requireCompanyAccess`) registry থেকে agency নেবে।
- **Preview (sample data):** macOS `npm run dev` production পড়ে read-only, আর নতুন RPC production-এ নেই যতক্ষণ Phase 1 migration apply না হয়; তাই board-এর একটা demo-লেবেল sample-data mode থাকবে (`upgrade-preview` ধাঁচে), যাতে owner localhost-এ "Organization যোগ → board/queue/matrix-এ আসে" ক্লিক করে দেখতে পারেন। Status শব্দ: "Preview (sample data)" বনাম "Local test" (PGlite) বনাম "Deployed"।
- Design: `docs/design/MASTER-DASHBOARD.md` (token, scale, `t(bn,en)`, emoji নয়, এক accent action, `—` placeholder)।
- Fee/profit হিসাব Finance-এ; board-এ link।

## ১০. Redirect প্রস্তাব (Phase 5, owner board দেখে অনুমোদনের পরে; পেজ মুছবে না)

| পুরোনো | নতুন |
|---|---|
| `/admin/companies/[company]/workflow` | board-এর URL (একই) |
| `/admin/companies/[company]/work` | board, stage `medical`/`takamul`/`manpower` |
| `/admin/companies/[company]/visa` | board stage `visa` (Visa Application Sheet = detail view) |
| `/admin/services/[service]`, `/admin/central-services` | board-এর service settings (rate, clinic, WhatsApp) |
| `/management/dashboard/{medical-center,takamol-center,bmet-center,work-center,work-management,visa-apply,issued-visas,paid-services}`, `/management/central-services/[company]` | agency-র নিজের board view; প্রতিটা owner-এর সাথে মিলিয়ে |
| `/workflow-center`, `/upgrade-preview/*` workflow/service preview | তালিকা করে owner-কে জিজ্ঞেস |

`/management/dashboard/passports` থাকছে।

## ১১. ঝুঁকি আর খোলা বিষয়

1. Preview: production migration-এর আগে board Central থেকে কিছুই পড়তে বা লিখতে পারে না (relay allow-list-এ নাম যোগ করলেও RPC production-এ নেই)। তাই Phase 3-এ demo-লেবেল sample-data mode (অংশ ৯); আসল data-র demo production migration (আলাদা অনুমতি) অথবা Supabase preview branch / local CLI+Docker-এর পরে — owner-এর সিদ্ধান্ত।
2. `passport_guard` অপরিবর্তনীয় আর AL ISLAH-এ enforcement বন্ধ থাকতে হবে (s15 pin, অংশ ৬)।
3. Provisioning production-এ `registry_writes_enabled` (এখন false) চালু না করা পর্যন্ত `REGISTRY_WRITES_DISABLED` দেয়; Master governance পেজ থেকে reason দিয়ে চালু করতে হয়। Master-এর administration তালিকায় (`s12_master_agencies`) নতুন agency-র নাম `coalesce(display_name, id)` হওয়ায় slug দেখাবে — ওই function-এ `a.name` যোগ করা পরের ছোট migration।
4. Services (paid order) নতুন agency-র জন্য command RPC-র পরের ধাপ (অংশ ৩-এর "জানা ফাঁক")।
4. 503 (`thawabet`, `ayman` ?view=workflow): পুরোনো path agency-র নিজস্ব project-এ RPC; নতুন board Central পড়ে, তাই এই path আর লাগে না। মূল কারণ এখনো আলাদা করে নিশ্চিত হয়নি।
5. Owner প্রশ্ন ১–৫ (brief অংশ ৭): default ধরা হয়েছে; উত্তর এলে data (catalog, mapping) বদলাবে, code নয়।
