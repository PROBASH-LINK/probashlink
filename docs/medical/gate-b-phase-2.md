# Batch 03 Medical · Gate B Phase 2

## রিলিজের দুই ধারার স্থানীয় সমন্বয়

PR #20-এর fetched head `3ebd5d638be4b9d10c272d223e27c4660602f4f6` এবং Medical-এর `a2632b141e48435c03e10f216d9398e4a8ae739e` নিয়ে পৃথক detached worktree-তে দুই-parent merge simulation করা হয়েছে। প্রথম সমাধানের commit `5a1a440a85bd4352bf6578be13ca9d78fc8ad989`, tree `390bba0d09a1cecbb2554a25b3358be82c7e778a`। মূল branch বা PR-এ এই merge করা হয়নি। দুই পাশের প্রতিটি conflict hunk ও Git-এর স্বয়ংক্রিয়ভাবে মেলানো আশপাশের পরিবর্তন পর্যালোচনা করা হয়েছে।

| Conflicting path | সমন্বিত আচরণ |
|---|---|
| handoff/batch-02-sprint-19/manifest-forward.json | Release projection-এর package ক্রম ও preflight রাখে। আগের Sprint-এর historical hosted-status observation তার নিজস্ব commit-এ সংরক্ষিত। |
| handoff/batch-02-sprint-19/native-packages.json | PR-এর release-level documentation pointer এবং native package definitions সংরক্ষিত। |
| handoff/batch-02-sprint-19/rpc-contracts.json | Release-এর RPC scope রাখা হয়েছে। পুরোনো missing-status snapshot-কে বর্তমান hosted status হিসেবে বহন করা হয়নি। |
| scripts/development/config.mjs | বিদ্যমান relay config-এর সঙ্গে loopback Medical-এর সীমাবদ্ধ opt-in মানগুলো রাখা হয়েছে। |
| scripts/development/relay.mjs | উভয় অনুমোদিত সঠিক callback origin রাখা হয়েছে; কাছাকাছি নামের domain গ্রহণ করা হয় না। |
| src/app/admin/page.tsx | PR-এর login dispatch, Master guard ও agency review link-এর সঙ্গে Medical loopback navigation রাখা হয়েছে। |
| src/app/agent/register/page.tsx | নিবন্ধন ও disabled intake আচরণ অক্ষত রেখে shared Bangladesh district catalog রাখা হয়েছে। |
| src/app/marketing-dashboard/page.tsx | PR-এর agency/section selection বজায় রেখে checked host-এর জন্য Medical preview prop যোগ হয়। |
| src/components/auth/WorkspaceSessionBoundary.tsx | Staff/Google session guard বহাল। উদ্দেশ্য-নির্দিষ্ট loopback Medical page নিজস্ব fixture session যাচাই করে। |
| src/components/market/LegacyWidgets.tsx | Recruiting widgets বহাল; Medical customer/partner path-এ নিজস্ব support entry ব্যবহৃত হয়। |
| src/components/marketing-dashboard/MarketingDashboard.tsx | আগের language ও action controls-এর সঙ্গে gated Medical link রাখা হয়েছে। |
| src/components/marketing-dashboard/marketing-dashboard.module.css | বিদ্যমান dashboard styles-এর সঙ্গে Medical navigation-এর scoped rules রাখা হয়েছে। |
| src/proxy.ts | Read-only, origin ও cron guard বহাল। সীমিত তালিকার synthetic loopback routes-এর পূর্বগৃহীত ব্যতিক্রম সংরক্ষিত। |
| tests/fixtures/dashboard-entry.mjs | আগের dashboard harness-এর সঙ্গে marketing preview ও Next headers-এর নির্দিষ্ট dependency মেলে। |
| tests/security/primary-development-google-auth.test.mjs | পূর্বের login cases এবং দ্বিতীয় অনুমোদিত callback ও lookalike denial cases রাখা হয়েছে। |
| tests/security/sprint19-compatibility.test.mjs | PR-এর তিনটি registration assertion এবং shared district module binding একই test-এ থাকে। |

এই baseline simulation-এ auth, relay, registration, Marketing ও Medical-এর ছয় suite-এ ৩৭/৩৭ এবং native recovery/rehearsal ও Marketing-এর তিন suite-এ ৮/৮ পাস। দ্বিতীয় run-এ disposable PostgreSQL binaries সক্রিয় ছিল। Production build ও build-এর TypeScript পাস। এই recovery test synthetic fixture নিয়ে চালানো হয়েছে; ঐতিহাসিক full production restore rehearsal মালিকের waiver অনুযায়ী অযাচাইকৃত আছে।

## Official WhatsApp

নয়টি notification family-এর বাংলা খসড়া, event aliases, প্রাপক ও fixed first-party login-protected destination [template catalog](../../supabase/functions/_shared/official-meta/medical-notices.ts)-এ আছে। Application, assignment, correction, document completion, receipt, payable, support, escalation ও owner alert-এর জন্য একটি করে static BODY রাখা হয়েছে। প্রস্তাবিত category UTILITY ও locale bn। Meta-এর প্রকৃত classification ও approval বাকি। [Meta template reference](https://developers.facebook.com/docs/graph-api/reference/whats-app-business-account/message_templates/)

Event ও recipient-এর company, order, subject, current role, consent ও opt-out মিলিয়ে লোকাল পরিকল্পনা স্থির হয়; একই business event এবং recipient একই deduplication key পায়। সাধারণ official sender নতুন Medical template namespace-কে hold করে। ভবিষ্যৎ enablement-এর আগে durable consent/recipient lookup, enqueue ও dispatch-এ পুনঃযাচাই, approved exact body/locale এবং portal authorization-এর পৃথক পরীক্ষা লাগবে। বিদ্যমান Edge ingress/queue tests signed webhook, retry, durable acknowledgement, duplicate, uncertain submission ও delivery handling যাচাই করে। WABA-তে পূর্বে দেখা `difolt` English Marketing template ছিল In review। কোনও খসড়া জমা বা message পাঠানো হয়নি।

## Database, Storage ও Finance

- **পরিচয় ও tenant** — Customer-এর Central account, বর্তমান Auth session ও JWT expiry, Partner institution/assignment এবং S11 staff/Master authority থেকে অনুমতি নির্ধারিত হয়। Medical binding-এ company ও order UUID দুটিই লাগে। নতুন customer/partner binding, operational grant বা worker membership স্বয়ংক্রিয়ভাবে দেওয়া হয় না।
- **Private documents** — নতুন private bucket-এ তিনটি slot ও ৬ MiB input; camera ও gallery উভয় পথ আছে। Read handle একবার ব্যবহারযোগ্য এবং session/assignment-bound। Clean verdict-এর পরেও সংশ্লিষ্ট review/release ও current revision মেলাতে হয়। Dedicated loopback gateway এবং এর সীমা [acceptance](gate-b-acceptance.md)-এ আছে।
- **Finance** — Pay Later ও Pay Now একই Central order binding ব্যবহার করে। অনুমোদিত merchant, verified BDT evidence, native receipt, receipt post, journal ও audit একই transaction-এ যুক্ত হয়। স্বাধীন maker/checker/poster, correction hold ও সর্বোচ্চ ৫০,০০০ পয়সা payable চালু থাকে। Receipt table-এর দুই পুরোনো report reader-এর exact source hash preflight করতে হয়। বদলে যাওয়া definition পেলে package বা পরবর্তী capture বন্ধ হয়।
- **Payment** — UddoktaPay webhook-এর shared-key header পরীক্ষা করার পর adapter server-side verify করে। Invoice, Medical merchant, company, order, request, transaction, amount ও BDT currency মিলতে হয়। বর্তমানে অনুমোদিত Medical merchant এবং merchant-specific sandbox response নেই। Evidence ছাড়া refund/settlement posting বন্ধ থাকে।
- **Migration** — [Manifest](gate-b-migration-manifest.md)-এর ছয়টি source মিলে একটি atomic transaction। ঐতিহাসিক Marketing/Ops fixture schema ও fake worker grants এতে নেই। Current assignment এখন canonical authority থেকে আসে। Worker creation শুধু Finance evidence-এর জন্য; caller membership ও merchant নিষ্ক্রিয় থাকে। Receipt lock contention-এ সম্পূর্ণ transaction ফেরত যাওয়া এবং retry-তে historical sentinel অক্ষত থাকার disposable প্রমাণ আছে।
- **সীমা** — Production Medical traffic বন্ধ। Sprint 27-এর চার frontend stage বহাল এবং detailed clinical backend স্থগিত। Hosted sign-in, live bucket, real partner, টাকা বা messaging দিয়ে acceptance হয়নি।

## অপারেটরের সিদ্ধান্ত

Hosted execution **HOLD**। প্রথমে [সীমাবদ্ধ অনুমোদনপত্র](gate-b-owner-approval.md)-এর operator, window, backup/PITR, private-object recovery, final SQL hash ও fresh live baseline নিশ্চিত করতে হবে। নতুন role membership, merchant, real document বা Meta send এই DDL window-এর অন্তর্ভুক্ত নয়। Preflight বা lock fail করলে transaction rollback; post-commit incident-এ নতুন entry point স্থগিত ও যাচাইকৃত forward repair করতে হবে। বিস্তারিত [rollback plan](rollback-plan.md)-এ।

## যাচাই ও কার্যকর সীমা

- Atomic SQL SHA-256 `566dbd251baaefe5b13be09310b4ced82240f3f69c1fc2603f1c4614237a2529`। Native পরীক্ষা ৩১/৩১ RLS table, ৬০ index, ২৫ fixed-search-path definer এবং API role-এ শূন্য direct write পেয়েছে। Package ও constituent hash [মেশিন-পাঠ্য তালিকা](../../output/medical-gate-b-phase2-20261125/checksums.json)-এ আছে।
- Routine local hardening-এ .env.local-এর mode 0644, owner ও বর্তমান port 3000 listener-এর OS user একই। মালিক অনুমোদন দিলে এই ফাইলের mode 0600 করার প্রস্তাব। ফাইলের মান পড়া বা mode পরিবর্তন এই অভিযানে করা হয়নি।
- Scanner-এ শুধু unofficial signature থাকলেও engine শূন্য exit code দিতে পারে। Adapter তাই pinned vendor CA, signed main ও সাম্প্রতিক daily archive চায়। Verified snapshot ছাড়া scanner unavailable থাকে। Actual engine দিয়ে benign sample ও inert antivirus test marker দুটোই পরীক্ষা করা হয়েছে।
- Primary port 3000-এ আগের fixture UI ও read-only relay থাকে। নতুন document gateway পৃথক disposable loopback-এ। Native SQL, HTTP responder এবং private bytes-এর পরীক্ষা local Supabase Auth/Storage deployment বা real-user canary-র সমতুল্য নয়। Merchant sandbox, Meta approval, operational private-object restore ও production পরিবেশের scanner capacity বাকি।
- Primary source, exact tested commit/tree, পৃথক integration simulation এবং individual command results shared evidence folder-এ সংরক্ষিত আছে। [Local evidence](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-gate-b-phase2-20261125/>)

## চূড়ান্ত application ও simulation evidence

| যাচাই | ফল |
|---|---|
| Primary application | `4e0655b6633152245c5121f59e11abafd8aaa7fe`, tree `783c11c186dc4525643271da1b67b7722d35e353`। প্রথম build-এ scanner subprocess-এর environment typing ধরা পড়েছিল। সংশোধিত commit-এ exact archive থেকে Next.js production build, আলাদা TypeScript check ও ১৪টি পরিবর্তিত TS/MJS ফাইলের ESLint পাস। |
| Exact application suites | ৮৩ পাস, ০ ব্যর্থ, ০ skip। Authority, SQL bundle, native writer, signed provider evidence, Storage, existing Medical sessions ও official WhatsApp coverage। |
| PR #20 সহ final simulation | লোকাল branch `codex/medical-gate-b-phase2-pr20-simulation`, commit `daf939a9b21688d1fa779658ff018b5c2eebe9c5`, tree `2bfaee1ce3be2c7e2b52a564da9b60b057d6bb87`। Final application যুক্ত করে ৭০ পাস, ০ ব্যর্থ, ০ skip এবং production build পাস। দুই run-এ কিছু পরীক্ষা অভিন্ন। |
| Browser | Exact production-mode build-এ Chromium-এ চার Medical page ও document API-তে ৪০৪। Primary port 3000-এ customer ও guided camera page ২০০ এবং দৃশ্যমান। |
| Security | Managed scanner primary ও আলাদা non-bare clone-এ setup স্বীকার করে, start-এ resolvable HEAD ত্রুটি দেয়। Managed pass দাবি করা হয়নি। Secret scan-এ exact tree-র ৩,০৩৬ ও browser build-এর ৮৪৭ text file-এ শূন্য match। Dependency audit-এ শূন্য reported advisory। |
| Recovery | বাস্তব ClamAV 1.5.5, main 63 ও daily 28193 দিয়ে exact source-এ clean এবং quarantine verdict পুনরায় যাচাই হয়েছে। নষ্ট signature archive ও unsigned-only inputs প্রত্যাখ্যাত। Receipt contention-এ পুরো transaction ফেরত যায় এবং পুনরায় চালানোয় পুরোনো রসিদ অক্ষত থাকে। Hosted full restore rehearsal এখনও অযাচাইকৃত। |

চূড়ান্ত documentation commit ও tree, দুই checkout-এর মিল, GitHub main, live alias এবং পৃথক test log-গুলোর সূচি [চূড়ান্ত রেকর্ডে](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-gate-b-phase2-20261125/final.json>) সংরক্ষিত।

স্থানীয় OpenGrep 2.0.0 দিয়ে সাতটি পরিবর্তিত runtime/package file-এ ৩৫টি JS/TS security rule চালানো হয়েছে। Scanner একটি সম্ভাব্য regex performance warning দিয়েছে (`central-payment.ts`, merchant origin)। Source review-এ origin আসে private server configuration থেকে; webhook body-র কোনো মান origin হিসেবে যায় না। প্রতিটি পুনরাবৃত্ত hostname label-এর delimiter একটি literal dot, যা label character set-এ নেই। তাই এই candidate-এ warning-টির জন্য ব্যবহারকারী-চালিত denial-of-service path চিহ্নিত হয়নি। এটি সীমিত ruleset-এর ফল; hosted configuration ও end-to-end authorization-এর পৃথক পরীক্ষা বাকি।
