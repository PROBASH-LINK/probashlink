# Hybrid Workflow Engine · Claude Code handoff

২৮ নভেম্বর ২০২৬, ভোর ৪:৩০ (Asia/Dhaka) · Claude (chat session) → Claude Code (VS Code, `/Users/miraj/probashlink`)

**এই document-এর অবস্থা: Designed।** এই session-এ কোনো code বা migration লেখা হয়নি, production-এ কিছু বদলায়নি। নিচের সব সংখ্যা read-only query, live browser আর code পড়ে পাওয়া। যেটা যাচাই হয়নি সেখানে "যাচাই হয়নি" লেখা আছে।

## ০. লক্ষ্য

Owner (মিরাজ) চান:

1. ৫টা agency-র Workflow আর Services-এর কাজ একটাই engine-এ, একসাথে চালু।
2. ভবিষ্যতে নতুন agency যোগ করতে **কোনো coding লাগবে না**। Master dashboard-এ শুধু Organization যোগ করলেই নতুন agency Workflow আর Services-এ চলে আসবে।
3. তারপর একই কাজের ডুপ্লিকেট পেজগুলো বন্ধ।

Workflow সহজ, সুন্দর আর কার্যকরী হতে হবে।

## ১. Owner-এর সিদ্ধান্ত (চূড়ান্ত, আবার জিজ্ঞেস করার দরকার নেই)

| # | সিদ্ধান্ত |
|---|---|
| 1 | **Hybrid পথ।** Workflow আর Services engine থাকবে Central database-এ, agency-র তালিকাও database-এ। CRM, chat, finance আর AI আগের জায়গায় থাকবে, এই কাজে ওগুলো নতুন করে লেখা হবে না। |
| 2 | নতুন করে বানানো নয়। বিদ্যমান `central_services_private` engine চালু করে বড় করতে হবে। |
| 3 | ৫টা agency একসাথে। THAWABET, SRP, MAHMUDA আর AYMAN-এর কোনো passport নেই, তারা শূন্য থেকে শুরু করবে। Migrate করার data শুধু AL ISLAH-এর। |
| 4 | নতুন board বসবে **এখনকার live Master landing**-এর ওপর (Codex-এর PR #27)। আগের "Work & Services" পাঁচ-item sidebar ফিরিয়ে আনা হবে না। |
| 5 | Master dashboard, Workflow, Services আর agency registry অংশে এখন থেকে **শুধু Claude** কাজ করবে। Codex এই অংশে কাজ বন্ধ রাখবে। |
| 6 | Lead intake আর engine একসাথে চলবে। Meta app-এর ধাপগুলো owner করবেন (অংশ ৮)। |

## ২. Repo আর production-এর বর্তমান অবস্থা

- **Checkout:** `/Users/miraj/probashlink`
- **Branch:** `claude/hybrid-workflow-engine`, বানানো হয়েছে `origin/main`-এর `b1c416d9` থেকে (PR #27)। এই commit-ই এখন live।
- **Push-এর সতর্কতা:** branch-এর upstream এখন `origin/main`। প্রথম push হবে `git push -u origin claude/hybrid-workflow-engine`। main-এ সরাসরি push নয়।
- **Working tree-তে অন্যের uncommitted কাজ আছে, ছোঁবে না, commit-এ নেবে না:** `.DS_Store`, `public/.DS_Store`, `next-env.d.ts`, `supabase/.temp/cli-latest`, `handoff/edge-redeploy/*`, `handoff/primary-development/README.md`, আর untracked `.worktrees/`, `docs/medical/*`, `handoff/audit-20261127/`।
- **এই ফাইল** (`handoff/hybrid-workflow-engine/README.md`) untracked। প্রথম commit-এ যোগ করে নেবে।
- **Dependencies:** আগের branch আর main-এর মধ্যে `package.json` আর `package-lock.json`-এ কোনো পার্থক্য পাইনি।
- **Production:** Vercel team `probashlink`, project `probashlink`। Live deployment `dpl_fACdEKYpitNLwvRYSE6VqZcZJRGZ` (`b1c416d9`), `probashlink.com` এটাতেই। আগের deployment `dpl_6CyPSAjZqSiScEUjy9chk9ck1Qup` (`54d0a6b5`) rollback candidate।
- **Central database:** Supabase project `qxuxaymcsrjpzjserwzd` ("PROBASH LINK Central"), Postgres 17। সর্বশেষ applied migration: `20261127202447 bkash_payments`, `20261127202402 sprint19_saudi_hub_services`।
- **বাকি ৪টা agency-র নিজস্ব Supabase project** আছে (ref: `src/lib/companies/business-project.ts`)। এই session-এ ওগুলো দেখা হয়নি।
- **Scripts:** `npm run dev` (`scripts/development/start.mjs`), `npm run lint`, `npm run typecheck`, `npm run test:security`।

## ৩. যাচাই করা তথ্য

### ৩.১ AL ISLAH-এর data: `public.passport_list`

৬৭৪টা row, সব AL ISLAH-এর। Table-এ agency বা company column নেই। প্রতিটা ধাপের status আলাদা text column-এ, কোনো history table নেই।

| Column | মান (সংখ্যা) |
|---|---|
| `status` | Active 522 · Delivered 140 · Visa Issued 8 · In-Processing 3 · Visa Requested 1 |
| `medical_status` | FIT 604 · Pending 69 · UNFIT 1 |
| `mofa_status` | Pending 319 · DONE 135 · `DONE\|<ISO তারিখ>` 9 · বাকি সব `SCHEDULED\|<ISO তারিখ>` |
| `takamol_status` | Pending 310 · LOAD-UNLOAD WORKER 165 · WAREHOUSE WORKER 156 · PASSED 19 · TRANSPORT CAR WORKER 11 · VEHICLE CLEANER 5 · NON-TAKAMOL (MOFA READY) 3 · PACKAGING WORKER 2 · খালি 2 · PASSED FOR LOAD-UNLOAD WORKER 1 |
| `bmet_status` | Pending 640 · COMPLETE 34 |
| `visa_status` | Pending 454 · DONE 220 |
| `ticket_status` | Pending 602 · ISSUE 72 |
| `show_in_work_mgt` | true 666 · false 8 |

Data-র সমস্যা:

- `mofa_status`-এ status আর তারিখ একই string-এ। **২১০টা** `SCHEDULED` record-এর তারিখ পার হয়ে গেছে। ১টা record-এ সাল ভুল (`SCHEDULED|202266-07-12T12:00:00`)।
- `takamol_status`-এ status আর trade-এর নাম মেশানো।

Bottleneck (Active ৫২২টার মধ্যে):

- Medical FIT কিন্তু Visa DONE নয়: **৩৬৮টা**। এর মধ্যে `medical_date` ৯০ দিনের বেশি পুরোনো: **১৭৪টা**। ৯০ দিন আমার ধরা সংখ্যা, ব্যবসার নিয়ম নয় (অংশ ৭, প্রশ্ন ২)।
- Visa DONE কিন্তু Ticket ISSUE নয়, আর Delivered নয়: **৯২টা**।

ধাপ-সংক্রান্ত column: `medical_status, medical_date, medical_progress, medical_center, is_medical_done, takamol_status, takamol_type, takamol_progress, is_takamol_done, police_status, mofa_status, tasheer_status, fit_card_status, visa_status, visa_submission_status, visa_issued_date, bmet_status, bmet_training_status, bmet_progress, manpower_type, ticket_status, takamol_ticket_status, flight_date, ksa_status, kafala_status, processing_office, is_hidden_medical, is_hidden_takamol, is_hidden_bmet, show_in_work_mgt`।

### ৩.২ বিদ্যমান engine: `central_services_private` (Central-এ)

| Table | Column |
|---|---|
| `orders` | id, company, service, passport_no, candidate_name, passport_id, passport_country, cycle, is_current, revision, last_command_receipt, last_workflow_receipt, created_by, created_at, updated_at, rate_id, amount_minor, currency, payment_state, payment_method, payment_reference, submitted_at, approved_at, approved_by, evidence_reference, review_reason, work_state, held, hold_reason, completion_proof, takamul_released_at, takamul_released_by, takamul_result, takamul_result_proof, takamul_result_by |
| `rates` | id, company, service, amount_minor, currency, active, reason, created_by, created_at |
| `company_config` | company, revision, feature_enabled, enforcement_enabled, dispatch_enabled, office_name, clinic, contact, notification_destination, destination_version, configured_by, configured_at |
| অন্যগুলো | `audit`, `command_log`, `documents`, `document_reservations`, `delivery_jobs`, `payment_evidence`, `exceptions`, `workflow_grants` |

Constraint (এগুলোই নতুন agency আর নতুন service আটকায়):

- `company_config.company` হলো PK, আর তাতে CHECK আছে: `company in ('alislah','thawabet','srp','mahmuda','ayman')`।
- `orders.company` আর `rates.company` FK দিয়ে `company_config(company)`-এ বাঁধা। অর্থাৎ ওই একটা CHECK-ই পুরো engine-কে ৫টা agency-তে আটকে রেখেছে।
- `orders.service` আর `rates.service`-এ CHECK: `medical`, `takamul`, `manpower`। MOFA, Visa, Ticket ইত্যাদি এখন engine-এ ঢুকতেই পারে না।
- `orders`: UNIQUE `(company, passport_no, service, cycle)` · `work_state in (waiting, in_progress, completed)` · `payment_state in (not_submitted, submitted, approved, rejected, refunded)` · `payment_method in (pending, manual)` · `currency = 'BDT'`।

Data: `orders` ১টা (alislah, manpower, waiting, not_submitted, ১ নভেম্বর) · `rates` ১৫টা active (৫ agency × ৩ service) · `company_config` ৫টা (সবার `feature_enabled` true, `enforcement_enabled` false, `dispatch_enabled` false) · `workflow_grants` ০টা।

Function (authorization helper আগে থেকেই আছে, এগুলোই ব্যবহার করবে): `is_master, require_master, company_actor, visible, gate, check_stage, passport_guard, details_guard, field_action, append_audit, immutable_audit, immutable_order_identity, check_keys, present, present_config, neutral, valid_text, recheck_reservation_actor`।

Migration: production-এ applied আছে `20261020203215 central_service_controls_disabled`, `20261023221820 central_services_fees_and_clinic_setup`, `20261023222143 central_services_destination_correction`। `supabase/migrations/`-এ `create table central_services_private.(orders|rates|company_config)` grep করে কিছু পাইনি। Schema বদলানোর আগে এর source SQL খুঁজে নেবে, না পেলে production থেকে schema পড়ে নেবে।

App code: `src/lib/central-services/` (`model.ts`-এ `centralCompanies` আর `centralServices` সরাসরি লেখা; সাথে `contracts.ts`, `server.ts`, `company-queue.ts`, `legacy-control.ts`, `delivery.ts`) আর `src/components/central-services/`।

### ৩.৩ একই কাজের জন্য আলাদা আলাদা table (ডুপ্লিকেটের মূল কারণ)

| Table | Row |
|---|---|
| `paid_services_private.requests` (+ `payments`) | 3, সব alislah। Column: id, company, service, amount, created_by, passport_id, candidate_name, passport_no, document_path, payment_state, checkout_nonce, payment_url, invoice_id, work_state, created_at, updated_at |
| `medical_payments_private.payments` (+ `requests`) | 44, সব alislah |
| `app_private.s19_saudi_services`, `s19_saudi_service_requests`, `s19_saudi_service_history` | 0 (Sprint 19, migration `20261127120000`) |
| `processing_private.passports` | 1। Column: id, company, country, name, passport_no, source_office, date_of_birth, passport_expiry, takamol_trade, created_by, created_at, revision |
| `app_private.operations_passport_requests`, `operations_work_audit` | 45, 45 |
| `mofa_private.requests`, `police_clearance_private.requests`, `takamol_private.payments`, `medical_check_private.requests`, `alislah_visa_supplier_private.requests`, `alislah_ksa_private.requests` | গোনা হয়নি |

সাথে `public.passport_list`-এর পুরোনো status column-ও চলছে। Design-এ প্রতিটার ভূমিকা ঠিক করতে হবে: কোনটা engine-এর অংশ হবে, কোনটা থেকে যাবে, কোনটা পরে বন্ধ হবে।

### ৩.৪ Agency কোথায় কোথায় সরাসরি লেখা

**Registry-র সম্ভাব্য ভিত্তি (Central-এ আছে):**

- `public.app_organizations` (id, name, active, created_at): ১টা row, "AL ISLAH INT"। সাথে `public.app_memberships` আর `public.app_record_ownership`।
- `lead_routing.agency` (id text, position, approved, receiving, connection_verified_until, last_staff): ৫টা row।
- `app_private.s12_agency_access` (agency_id, state, revision, updated_by, updated_at): ১টা row। সাথে `s12_agency_history`, `s11_agency_grants`।
- Repo-র migration `20261126140000_central_organization_lifecycle.sql` বানায় `lead_routing.organization_workspace` আর তার audit table। **এটা production-এ applied নয়** (schema_migrations-এ নেই, table-ও নেই)।
- UI: `OrganizationLifecycle.tsx`, `OrganizationWorkspaceDirectory.tsx`, `OrganizationRoleAssignments.tsx`, `AgencyIntake.tsx` (সব `src/components/master-dashboard/`-এ)। Live Executive overview দেখায়: Registered agencies 5 · Explicitly activated 1 · No lifecycle decision 4।

**Code:**

- `src/lib/companies/catalog.ts`: `companies`, `companyLabels`, `companyDetails`, `companyServices` (প্রতি agency-র আলাদা `accessRpc: app_my_<agency>_access`), `isIsolatedCompanyId`।
- `src/lib/central-services/model.ts`: `centralCompanies`, `centralServices`।
- `src/lib/master-dashboard/menu-routes.ts`: প্রতিটা module-এর জন্য agency-ভিত্তিক key।
- `src/app/admin/companies/[company]/[module]/page.tsx`: `company === 'alislah'` ধরে আলাদা শাখা।
- `src/app/api/companies/`: `[company]`-এর পাশে আলাদা `thawabet`, `srp`, `mahmuda`, `ayman` folder।
- আনুমানিক হিসাব (আগের branch-এ মাপা): নাম সরাসরি লেখা আছে alislah ২৮৬টা ফাইলে, mahmuda ৮৫, thawabet ৭৯, ayman ৭৯, srp ৩৭। এক agency-র নামে বানানো ফাইল ৫৮টা।

**Database:** ৩১টা table-এর CHECK-এ ৫টা নাম লেখা: `legacy_documents_private.bindings`, `medical_payments_private.payments`, `mobile_private.{outbox, push_event_index, push_dirty_sources, lead_assignments, notification_receipts}`, `paid_services_private.requests`, `staff_group_images_private.attachments`, `agent_knowledge_private.entries`, `ai_learning_private.{active_releases, feedback}`, `ai_private.{customer_chat_config, customer_website_voice}`, `app_private.{employee_contacts, employee_deletions, employee_setups, operations_work_audit, staff_assignment_activations}`, `central_services_private.company_config`, `customer_private.{accounts, documents, requests, verifications}`, `medical_check_private.config`, `public.{passport_reader_details, passport_reader_files, passport_reader_settings}`, `reporting_private.{hourly_assignment_events, hourly_reply_actors, hourly_staff_reply_events}`। এছাড়া ২২৩টা function-এর ভেতরে agency-র নাম আছে।

**এই কাজের সীমা:** শুধু Workflow আর Services engine registry-নির্ভর হবে। বাকি table আর module এই কাজে বদলাবে না। তাই নতুন agency এক ক্লিকে পাবে Workflow board, stage, rate আর Master-এর নজরদারি। Inbox, AI, নিজস্ব domain এসব নিজে থেকে পাবে না। শেষ report-এ এই তালিকা পরিষ্কার লিখবে।

### ৩.৫ Live পেজ (Master session-এ দেখা, ২৭–২৮ নভেম্বর)

| URL | যা দেখা গেছে |
|---|---|
| `/admin?view=operations` | "Recruitment & visa" hub। Card: Passport List, Central Services & Fees, Workflow, Visa Center, Work Center, প্রতিটার নিচে agency-র তালিকা |
| `/admin/companies/alislah/workflow` | Tab: Workflow, Work Expense, Visa Expense। "Workflow Status"-এ ৮টা stage accordion: Medical, Takamol, Police Clearance, MOFA & Finger, OKALA, VISA, MANPOWER, Flight / Ticket। Row না খুললে সংখ্যার জায়গায় "—" |
| `/admin/companies/alislah/work` | Work Center: Medical, Takamol, BMET। মূলত fee আর profit-এর হিসাব |
| `/admin/companies/alislah/visa` | Visa Application Sheet: Apply Sheet 46, Issued Visas 56, Delivery Ready, Iqama Pending 32, Issued Iqama। Validity column-এ "Expired" বা "20 Days Left" |
| `/management/dashboard/passports` | Passport list (674), New Registration। Agency workspace-এর UI |
| `/admin/central-services`, `/admin/services/manpower` | একই "কেন্দ্রীয় সার্ভিস নিয়ন্ত্রণ" পেজ: rate, clinic referral, WhatsApp গন্তব্য। কাজের তালিকা নেই |
| `/admin/services/mofa-finger` | শুধু "পরবর্তী ধাপে যোগ হবে" লেখা |
| `/admin/companies/{thawabet, mahmuda, ayman}/workflow` | **"Could not load workflows"**। thawabet আর ayman-এ `GET /api/companies/<agency>/read-model?view=workflow` 503 দেয়। srp দেখা হয়নি |

503-এর code path: route → `originalWorkspaceMaster` → `masterWorkspaceRpc` → agency-র নিজস্ব project-এর RPC `company_master_workflow_page` (`supabase/destination-migrations/<agency>/20261119054000_master_passport_workflow.sql`)। এটা env `<AGENCY>_MASTER_WORKSPACE_MODE=bound-master` থাকলেই চলে, না থাকলে agency-র `workspace` Edge Function-এ যায়। মূল কারণ নিশ্চিত করা হয়নি। Central board চালু হলে Workflow-এর জন্য এই path আর লাগবে না।

আরেকটা গরমিল: Workflow-এ Medical খুললে Pending দেখায় ৬টা, DB-তে `medical_status = 'Pending'` ৬৯টা। কারণ যাচাই হয়নি (অংশ ৭, প্রশ্ন ৩)।

### ৩.৬ অন্য ঝুঁকি

- Supabase security advisor-এ এই শ্রেণির warning আছে: `anon_security_definer_function_executable`, `authenticated_security_definer_function_executable`, `function_search_path_mutable`, `auth_leaked_password_protection`। বিস্তারিত বিশ্লেষণ করা হয়নি। নতুন function-এ এগুলো যেন না হয়।
- PR #26 আর #27 আগের Master dashboard-এর কাজ বদলে দিয়েছে। সিদ্ধান্ত ৫ সেই কারণেই।

## ৪. কাজের ধাপ

প্রতিটা ধাপ শেষ করে যাচাই করবে, তারপর পরেরটায় যাবে।

### Phase 0 · পড়া আর design (code নয়)

পড়বে: `AGENTS.md`, `handoff/primary-development/README.md`, `handoff/audit-20261127/README.md`, `docs/design/MASTER-DASHBOARD.md`, `src/lib/central-services/*`, `src/components/central-services/*`, `MasterWorkflowWorkspace.tsx`, `src/components/passports/FreshWorkflowWorkspace.tsx`, `src/lib/master-dashboard/control-center.ts`, `MasterSectionDashboard.tsx`, `supabase/migrations/20261126140000_central_organization_lifecycle.sql`, `supabase/migrations/20261127120000_sprint19_saudi_hub_services.sql`। AGENTS.md অনুযায়ী shared handoff log আর worklist-ও পড়বে।

তারপর এক পাতার `handoff/hybrid-workflow-engine/DESIGN.md` লিখবে। তাতে থাকবে: registry কোন table-এ, stage model, authorization, AL ISLAH bridge, অংশ ৩.৩-এর প্রতিটা table-এর ভূমিকা, আর redirect-এর তালিকা। সারাংশ ১০ লাইনে owner-কে দেখাবে। অংশ ৭-এর প্রশ্নে উত্তর না পেলে সেখানে লেখা default ধরে এগোবে।

### Phase 1 · Database ভিত্তি (migration ফাইল আর local test; production-এ apply নয়)

1. **Agency registry:** Central-এ একটাই table হবে agency-র একমাত্র উৎস। থাকবে slug (এখনকার `company` মানের সাথে মিল রেখে), নাম, license, logo, রং, সক্রিয় কিনা। অংশ ৩.৪-এর বিদ্যমান table থেকে যেটা মানায় সেটা বাড়াবে, দরকার না হলে নতুন table নয়। এখনকার ৫টা agency একই slug দিয়ে seed হবে।
2. **CHECK-এর জায়গায় FK:** `company_config.company`-এর ৫ নামের CHECK বাদ, registry-তে FK।
3. **Service আর stage catalog:** `orders.service` আর `rates.service`-এর CHECK-এর জায়গায় catalog table-এ FK। Catalog-এ থাকবে key, বাংলা আর English label, ক্রম, ধরন (টাকার service নাকি শুধু processing ধাপ), গন্তব্য দেশ, `validity_days` (ফাঁকা থাকতে পারে), সক্রিয় কিনা। Saudi Arabia-র জন্য এখনকার ৮টা stage এখনকার ক্রমে seed হবে। ক্রম data হিসেবে থাকবে, code-এ নয়।
4. **Stage-এর অবস্থা আর history:** প্রতি (agency, passport, stage)-এ একটা চলতি অবস্থা, সাথে append-only event table (আগের অবস্থা, নতুন অবস্থা, নির্ধারিত তারিখ, কে, কখন, note)। Status আর তারিখ আলাদা column-এ। `orders.work_state` বাড়ানো ভালো নাকি নতুন table, DESIGN.md-তে যুক্তিসহ ঠিক করবে।
5. **`provision_agency` RPC:** শুধু Master চালাতে পারবে, একটাই transaction, বারবার চালালেও একই ফল। Registry row, `company_config` row আর stage চালু করে। **Fee অনুমান করবে না:** rate ঠিক না থাকলে agency চালু হবে, কিন্তু board-এ "rate ঠিক করা হয়নি" দেখাবে।
6. **Authorization:** Master সব দেখবে, agency-র লোক শুধু নিজেরটা। বিদ্যমান `is_master`, `company_actor`, `visible`, `gate` ব্যবহার করবে। Agency-র নাম দেওয়া RPC-র (`app_my_<agency>_access`) ওপর নির্ভর করা যাবে না, নইলে নতুন agency-র staff ঢুকতে পারবে না। `app_memberships` কাজে লাগে কিনা দেখবে। নতুন function-এ `search_path` নির্দিষ্ট থাকবে, anon-এর EXECUTE থাকবে না।
7. সব পরিবর্তন additive। বিদ্যমান column বা table drop নয়। প্রতিটা migration-এর rollback SQL লিখে রাখবে।
8. Local-এ disposable fixture দিয়ে test। `tests/security/`-এ agency isolation-এর test যোগ করবে।

### Phase 2 · App: registry থেকে agency

- Server-side registry reader। Engine-এর route, hub আর board এখান থেকে agency-র তালিকা নেবে, `centralCompanies` বা `Object.values(companies)` থেকে নয়।
- Engine route-এ `[company]` যাচাই হবে registry দিয়ে।
- Master-এর Organization যোগ করার form `provision_agency` ডাকবে। সফল হলে redeploy ছাড়াই নতুন agency board-এ আসবে।
- Logo না থাকলে নামের আদ্যক্ষর দেখাবে।
- `catalog.ts` থাকবে, কারণ পুরোনো module ওটা ব্যবহার করে।

### Phase 3 · Workflow board (localhost preview)

- **ঢোকার পথ:** live landing-এর Workflow card (`control-center.ts`-এ `workflow` entry)। প্রতি card-এর নিচে agency-র লম্বা তালিকার বদলে একটাই board।
- **গঠন:** ওপরে agency selector। নিচে stage-এর সারি, প্রতিটায় সংখ্যা আর লাল রঙে exception। Stage-এ click করলে একটাই কাজের তালিকা (queue), update শুধু সেখানে। প্রতিটা passport-এ history দেখা যাবে।
- **Master-এর "সব agency" view:** ছোট matrix, সারিতে stage, কলামে agency, ঘরে সংখ্যা।
- **Exception:** নির্ধারিত তারিখ পার, মেয়াদ শেষের পথে (`validity_days` থাকলেই), অনেক দিন আটকে থাকা (সীমা data থেকে)।
- সংখ্যা পেজ খুললেই দেখাবে, row খুলতে হবে না।
- Fee আর profit-এর হিসাব Finance-এ যাবে, board-এ শুধু link।
- **ডিজাইন:** `docs/design/MASTER-DASHBOARD.md` মেনে। World-class, colorful, simple, clean, লেখা কম। Interface-এ emoji নয়। বাংলা আর English দুটোই।

### Phase 4 · AL ISLAH bridge আর backfill (owner-এর অনুমতি লাগবে)

- AL ISLAH-এর পুরোনো পেজ `public.passport_list` পড়ে। Phase 5 পর্যন্ত ওগুলো চালু থাকতে হবে।
- Board থেকে update হলে engine আর পুরোনো column দুটোই বদলাবে। পুরোনো পেজ থেকে update হলে সেটাও event হিসেবে উঠবে। পদ্ধতি DESIGN.md-তে ঠিক করবে।
- Backfill-এর আগে owner-কে দেখাবে: (ক) ২১০টা মেয়াদ-পার MOFA আর ভুল সালের record-এর তালিকা, প্রস্তাবিত সংশোধনসহ, (খ) পুরোনো মান থেকে নতুন অবস্থার mapping (যেমন `takamol_status`-এর trade-এর নাম)। অনুমতি পেলে তবেই data বদলাবে।
- Passport-এর তালিকায় ব্যক্তিগত তথ্য থাকে। ওই তালিকা git-এ commit করবে না।

### Phase 5 · ডুপ্লিকেট পেজ বন্ধ (owner board যাচাই করার পরে)

পেজ মুছবে না, redirect করবে। প্রস্তাবিত তালিকা (চূড়ান্ত তালিকা DESIGN.md-তে, owner-এর অনুমতির পরে চালু):

| পুরোনো | নতুন |
|---|---|
| `/admin/companies/[company]/workflow` | এটাই board-এর URL থাকবে |
| `/admin/companies/[company]/work` | Board-এর Medical, Takamol বা Manpower stage |
| `/admin/companies/[company]/visa` | Board-এর Visa stage। Visa Application Sheet থাকবে ওই stage-এর detail view হিসেবে |
| `/admin/services/[service]` | Board-এর সংশ্লিষ্ট stage |
| `/admin/central-services` | Board-এর service settings (rate, clinic, WhatsApp গন্তব্য) |
| `/management/dashboard/{medical-center, takamol-center, bmet-center, work-center, work-management, visa-apply, issued-visas, paid-services}`, `/management/central-services/[company]` | Agency-র নিজের board view। AL ISLAH staff এগুলো রোজ ব্যবহার করে, তাই প্রতিটা আলাদা করে owner-এর সাথে মিলিয়ে নেবে |
| `/workflow-center`, `/upgrade-preview/*`-এর workflow আর service preview | তালিকা করে owner-কে জিজ্ঞেস করবে |

`/management/dashboard/passports` (Passport List আর নতুন registration) থাকবে।

### Phase 6 · যাচাই আর release

- `npm run lint`, `npm run typecheck`, `npm run test:security`, আর যে অংশ বদলেছে তার test।
- চলমান dev server ব্যবহার করবে (port 3000), বন্ধ থাকলে VS Code terminal-এ `npm run dev`। Owner-কে localhost-এ live demo দেখাবে।
- Branch-এ commit, তারপর `git push -u origin claude/hybrid-workflow-engine`। main-এ PR, production migration আর deployment প্রতিটার জন্য owner-এর আলাদা অনুমতি। Release-এর নিয়ম AGENTS.md-তে (rollback deployment যাচাই, manual domain promotion)।
- Worklist আর `SHARED-HANDOFF.md` update করবে। এই chat session ওই folder-এ ঢুকতে পারেনি, তাই ২৮ নভেম্বরের entry (অংশ ১-এর সিদ্ধান্ত, বিশেষ করে Codex-এর বিরতি) তুমি লিখবে।

## ৫. কাজ শেষ ধরা হবে যখন

1. Local-এ Master থেকে একটা Organization যোগ করলে (demo লেবেল দেওয়া fixture) সেটা board, stage queue আর Master matrix-এ আসে। Code, migration, env বা redeploy কিছুই লাগে না।
2. ৫টা agency-র board খোলে, কোনোটায় "Could not load" নেই।
3. AL ISLAH-এর board-এর সংখ্যা database-এর সংখ্যার সাথে মেলে, আর পুরোনো পেজগুলো আগের মতো চলে।
4. Agency A-র লোক agency B-র data পড়তে বা বদলাতে পারে না। Test দিয়ে প্রমাণ।
5. প্রতিটা stage বদলের history থাকে: কে, কখন, কী থেকে কী।
6. ডুপ্লিকেট পেজ নতুন board-এ redirect হয়।
7. Owner-এর অনুমতি ছাড়া production-এ কিছু বদলায়নি।

## ৬. নিয়ম

- Production change, deployment, migration, data মোছা বা বদলানো, permission বদল, কাউকে বার্তা পাঠানো: প্রতিটার আগে owner-এর স্পষ্ট অনুমতি।
- Designed, Local, Preview, Deployed, Delivered আলাদা করে বলবে। প্রমাণ ছাড়া "test pass" বা "সমাধান হয়েছে" নয়।
- চলমান architecture, code আর data যতটা সম্ভব অক্ষত। অপ্রয়োজনে নতুন করে বানানো নয়।
- Agency isolation, Supabase permission আর data-র নির্ভরযোগ্যতায় কোনো ছাড় নয়।
- চাকরি, বেতন, fee, license, visa বা সময়সীমা নিয়ে অনুমান নয়। Demo content-এ demo লেবেল।
- এই Next.js version আলাদা। Code লেখার আগে `node_modules/next/dist/docs/` দেখবে (AGENTS.md)।
- Owner-এর সাথে সহজ পেশাদার বাংলায় কথা, technical term English-এ। তাঁর কথায় ভুল বা ঝুঁকি থাকলে যুক্তিসহ বলবে, সাথে ২–৩টা বিকল্প আর নিজের সুপারিশ।

## ৭. Owner-এর কাছে খোলা প্রশ্ন (উত্তর না পেলে default ধরে এগোবে)

| # | প্রশ্ন | Default |
|---|---|---|
| 1 | Saudi Arabia-র stage-এর আসল ক্রম কী? সব passport কি সব ধাপ দিয়ে যায় (যেমন non-Takamol)? | এখনকার ৮টা stage এখনকার ক্রমে, data হিসেবে। যেকোনো passport-এ কোনো stage "প্রযোজ্য নয়" করা যাবে |
| 2 | Medical-এর মেয়াদ কত দিন? | `validity_days` ফাঁকা থাকবে, মেয়াদের exception বন্ধ। Visa Center এখনই "Expired / N Days Left" হিসাব করে, তার নিয়ম code-এ খুঁজে owner-কে দেখিয়ে নিশ্চিত করবে |
| 3 | Workflow-এ Medical-এ ৬টা, DB-তে ৬৯টা Pending। Filter ইচ্ছা করে? | `FreshWorkflowWorkspace`-এ filter খুঁজে owner-কে জানাবে। নতুন board-এ filter দৃশ্যমান থাকবে |
| 4 | AL ISLAH-এর কোন passport engine-এ উঠবে? | প্রস্তাব: ৫২২টা Active। অনুমতির অপেক্ষা |
| 5 | Agency-গুলোর আইনগত মালিক owner নন। তাদের passport আর service-এর data Central-এ রাখা নিয়ে agency-র সম্মতি | Owner-এর দায়িত্ব। Design-এ data agency অনুযায়ী আলাদা আর export করার মতো রাখবে |

## ৮. সমান্তরাল কাজ: Lead intake

- শেষ lead ২১ নভেম্বর, শেষ WhatsApp message ২২ নভেম্বর (Central-এর `public.leads`, `public.whatsapp_messages`)। গত ২৪ ঘণ্টায় ০টা।
- কারণ আর আগের পদক্ষেপ: `handoff/audit-20261127/README.md`। Owner-এর ২৭ নভেম্বরের সিদ্ধান্ত: পুরোনো agency-ভিত্তিক নম্বর বন্ধ থাকবে। লক্ষ্য একটাই PROBASH LINK API নম্বর (+880 1990-521439), যেখান থেকে lead সব agency-র সক্রিয় staff-এর মধ্যে round-robin-এ যাবে। সেই pipeline এখনো নেই।
- **আটকে আছে owner-এর ধাপে:** নতুন Meta app-এর App Secret, access token, privacy URL আর Live mode। Owner এগুলো শেষ করলে intake-এর কাজ ধরবে। ততক্ষণ engine-এর কাজ চলবে।

## ৯. শেষ report-এর format

চারটা বিষয়, সংক্ষেপে: **Completed | Tested | Pending | Preview URL**
