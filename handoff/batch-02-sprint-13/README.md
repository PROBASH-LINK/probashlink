# Sprint 13 · Central Admin Dashboard

নিবেদিত শাখা `codex/batch-02-sprint-13-central-dashboard`। Sprint 12 ভিত্তি `43dbb23f5d0d25e6cc944cedf251020c82d52dfd`, ট্রি `39d0304d43738b93e814b598d3b863bbde8334ee`। স্বাভাবিক প্রবেশপথ `/central`। অনুমোদিত এজেন্সি সরাসরি খোলার পথ `/central?agency=<id>`।

## পরিচয় ও বরাদ্দ

- সার্ভার প্রতিবার Auth ব্যবহারকারী এবং Sprint 11-এর বর্তমান Central ভূমিকা যাচাই করে। একাধিক কার্যকর ভূমিকা থাকলে সাধারণ লগইনে ভূমিকা নির্বাচন করা যায়। যাচাইকৃত Master-এর বিদ্যমান প্রবেশপথ অগ্রাধিকার পায়। কোনো ভূমিকাই এক এজেন্সির অনুমতি অন্য এজেন্সিতে যোগ করে না।
- খালি বরাদ্দসহ সক্রিয় Central অ্যাকাউন্ট ঢুকতে পারে। সর্বোচ্চ তিনটি নির্বাচিত এজেন্সির তালিকা, অধিকার ও পরিবর্তনের ইতিহাস আগের Sprint-এর একই টেবিল ও লেনদেন থেকে আসে। কাজের মাঝেও মেয়াদ, স্থগিতকরণ ও প্রত্যাহার কার্যকর। সরাসরি URL, query, cookie বা ক্লায়েন্টের role কর্তৃত্ব দেয় না।
- Master-এর জন্য বিদ্যমান নিয়ন্ত্রণ ব্যবহার করেই নতুন বরাদ্দ বা প্রত্যাহার করতে হয়। কর্মীর কাছে একটি এজেন্সি অর্পণ এবং সেই কর্মীকে একটি অপারেশনাল কাজ দেওয়ার অধিকার পৃথক।

## কার্যক্রম ও তথ্যের উৎস

| মডিউল | স্থানীয়ভাবে যাচাই করা আচরণ |
| --- | --- |
| Overview ও Compare agencies | বরাদ্দকৃত এজেন্সিগুলোর অনুমোদিত সূচক ও রিপোর্টের সময়। তুলনার জন্য সংশ্লিষ্ট এজেন্সিতে আলাদা `report.view` লাগে। প্রতিটি উৎসের খালি, অনুপলব্ধ ও অনুমতিবিহীন অবস্থা আলাদা। |
| Staff ও Tasks | এজেন্সিভিত্তিক রাউটিং কর্মীর অবস্থা, নির্ধারিত ও সময়-পেরোনো ফলো-আপ, সম্পন্ন ইনকোয়ারি। কর্মী ও কাজের উভয় অধিকার থাকলে কর্মীভিত্তিক সংখ্যাগুলো পাওয়া যায়। ফিল্টার, অনুসন্ধান ও পৃষ্ঠাভিত্তিক তালিকা আছে। |
| Recruitment | সংশ্লিষ্ট permission অনুযায়ী লিড, ইনকোয়ারি, পাসপোর্ট, ভিসা, মেডিকেল, BMET, ফ্লাইট, ইকামা এবং স্ক্যান নথিভুক্তির অবস্থা। তালিকায় পূর্ণ পাসপোর্ট নম্বর, গ্রাহকের যোগাযোগ, ব্যক্তিগত নোট বা ডকুমেন্টের URL পাঠানো হয় না। |
| Finance | রসিদ ও আর্থিক রিপোর্টের আলাদা অনুমতি। যাচাইকৃত উৎস থেকে রসিদের অবস্থা, অনুমোদিত জমা এবং সমর্থিত ক্ষেত্রে বকেয়া। অসংগত বা অনুপস্থিত তথ্য অজানা থাকে। রসিদ তৈরি, অর্থ যাচাই, অনুমোদন, সমন্বয় ও export-এর জন্য পৃথক কর্তৃত্ব প্রয়োজন। এই ড্যাশবোর্ডে আর্থিক কার্যক্রম শুধু পড়া যায়। |
| Activity | নির্বাচিত এজেন্সির Sprint 11 বরাদ্দ ও অনুমতি, Sprint 12 lifecycle এবং বিদ্যমান রাউটিং অডিট থেকে সিদ্ধান্ত ও সময়। প্রত্যাহারের পর সেই এজেন্সির ইতিহাস পুনরায় পড়ার পথ বন্ধ হয়। |

`GET /api/central/assignments` বর্তমান বরাদ্দ ও সেশনের scope দেয়। `GET /api/central/workspace` একটি এজেন্সি ও নির্দিষ্ট অংশের ফল ফেরায়। `POST /api/central/tasks/status` বিদ্যমান অ্যাসাইনমেন্ট, সংশ্লিষ্ট কর্মীর নিজস্ব write authority, `staff.task.view`, `staff.task.edit`, নিশ্চিতকরণ এবং বর্তমান revision পুনর্যাচাই করে। বিদ্যমান `app_marketplace_save_work` একই লেনদেনে পরিবর্তন ও অডিট লেখে। এই প্রবেশপথ অন্য কর্মীর কাজ নিজের নামে নেওয়া বা পুনর্বণ্টনের অনুমতি দেয় না।

## ডেটাবেস ও প্রকাশ

কেন্দ্রীয় মাইগ্রেশনের ক্রম `20261123190837_sprint11_access_control`, `20261123193546_sprint12_master_dashboard`, `20261123202357_sprint13_central_dashboard`। নতুন মাইগ্রেশন তিনটি caller-bound RPC প্রস্তুত করে। চারটি পৃথক এজেন্সির Central-এ রাখা কপি ব্যবহারের জন্য সংশ্লিষ্ট ডোমেইনের উৎস ও মেয়াদ স্বাধীনভাবে যাচাইকৃত হতে হয়। মাইগ্রেশনে সেই প্রমাণ খালি থাকে। AL ISLAH-এর ব্যবস্থাপনা উৎসের জন্য canonical issuer এবং একটিমাত্র সক্রিয় ব্যবস্থাপনা organization যাচাই হয়। লেখার জন্য আগের communications write rollout ও ডেটাবেসের marketplace write control দুটিই প্রয়োজন।

প্রোডাকশন ও live এজেন্সিতে কিছু প্রয়োগ করা হয়নি। ভবিষ্যৎ rollback করলে প্রথমে আগের অ্যাপ সংস্করণ ফিরিয়ে, Sprint 13-এর reviewed rollback SQL দিয়ে নতুন RPC-গুলোর execution বন্ধ করতে হবে। আগের বরাদ্দ, উৎস যাচাইয়ের প্রমাণ, অডিট ও ব্যবসায়িক রেকর্ড সংরক্ষিত থাকবে।

## স্থানীয় পরীক্ষা পুনরায় চালানো

পরীক্ষাগুলো কৃত্রিম অ্যাকাউন্ট ও রেকর্ড ব্যবহার করে। `node --test tests/security/sprint13-*.test.mjs` চালানোর সময় `PROBASH_TEST_PG_BIN` ও `PROBASH_TEST_PG_CLIENT` স্থানীয় PostgreSQL binary directory এবং `pg` client module-এ সেট করলে পৃথক সংযোগের concurrency পরীক্ষাও চলে। পূর্ণ TypeScript, পরিবর্তিত কোডে ESLint এবং Git diff আলাদাভাবে যাচাই করতে হবে।

Chromium পরীক্ষার জন্য credential-free worktree-তে `APP_ORIGIN=http://localhost:44772`, `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:44771` এবং `NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa` দিয়ে স্থানীয় production build তৈরি করতে হবে। `node tests/browser/sprint13-central.browser.mjs` ওই build, loopback Auth/RPC transport ও disposable PGlite চালায়। প্রয়োজন হলে `SPRINT13_PLAYWRIGHT` ও `SPRINT13_CHROME` দিয়ে স্থানীয় Playwright module এবং Chromium executable নির্বাচন করুন।

## উৎস এবং কার্যক্ষমতার সীমা

Central উৎস থেকে কোনো সূচক অনুপলব্ধ হলে নির্বাচিত এজেন্সির বিদ্যমান রিপোর্ট থেকেও যাচাই করা যায়। এজন্য ওই রিপোর্টের উৎস কনফিগার করা থাকতে হয়। একই ব্যবহারকারীর সক্রিয় native owner বা admin সদস্যপদ এবং সংশ্লিষ্ট Central permission দুটোই প্রয়োজন। রিপোর্ট পড়ার পর আবার উভয় কর্তৃত্ব যাচাই হয়। ইন্টারভিউয়ের মতো সূচকে রিপোর্ট যদি কেবল মোট সংখ্যা দেয়, ড্যাশবোর্ডে সেই সংখ্যা এবং রিপোর্টের সময় দেখা যায়। বিস্তারিত রেকর্ডের অবস্থা আলাদা করে দেখানো হয়।

এই Sprint-এ সমর্থিত লেখার কাজ নিজের বরাদ্দকৃত ইনকোয়ারির অবস্থা পরিবর্তন। বর্তমান চুক্তি দিয়ে অবাধে কর্মী নিয়োগ, কাজ পুনর্বণ্টন, আর্থিক অনুমোদন বা লেনদেন করার ব্যবস্থা নেই। বাস্তব এজেন্সির উৎস চালু করা ও production যাচাই আলাদা অনুমোদনের বিষয়।

## স্থানীয় গ্রহণযোগ্যতা যাচাই · ২৪ নভেম্বর ২০২৬

| পরীক্ষা | ফলাফল |
| --- | --- |
| Sprint 13 | ২৬/২৬ পাস। ডেটাবেস ৮, API ১০, ড্যাশবোর্ড ৫, প্রবেশপথ ৩। |
| Sprint 11–12 ও পাঁচ এজেন্সির ডেমোসহ মূল পরীক্ষা | ২২৯/২২৯ পাস। এর মধ্যে Sprint 13-এর ২৬টি রয়েছে। |
| সংশ্লিষ্ট কোম্পানি API ও রিপোর্ট | ৩৫/৩৫ পাস। মূল পরীক্ষার সঙ্গে ২৭টি অভিন্ন। দুই রান মিলিয়ে ২৩৭টি স্বতন্ত্র পরীক্ষা পাস, বাদ পড়েছে ০। পুরোনো VM-এ অনুপস্থিত দুটি module binding যোগ করার পর আগের ৮টি business API পরীক্ষাই পাস করেছে। |
| পৃথক ডেটাবেস সংযোগ | একটি বরাদ্দ থাকা অবস্থায় শেষ দুটি স্লটের জন্য চারটি সমসাময়িক অনুরোধে দুটি সফল এবং দুটি প্রত্যাখ্যাত। অপেক্ষমাণ task write-এর আগে বরাদ্দ প্রত্যাহৃত হলে রেকর্ড অক্ষত থাকে। |
| অনুসন্ধান ও পৃষ্ঠা | ১০৬টি কৃত্রিম এজেন্সি, যার ১০২টিতে একই স্থানীয় কর্মী আইডির ৪৭টি করে রেকর্ড। ৪,৭৯৪টি রেকর্ডের মধ্যে নির্বাচিত এজেন্সির পৃষ্ঠাগুলো যথাক্রমে ২০, ২০, ৭ ও ০টি ফল দিয়েছে। |
| Chromium | ১১/১১ পাস। ডেস্কটপ ১৩৬৬×৮৪০ ও মোবাইল ৩৯০×৮৪৪। স্থানীয় সাইন-ইন, অননুমোদিত এজেন্সি ও Master API প্রত্যাখ্যান, এজেন্সি বদলে আগের Finance তথ্য অপসারণ, খালি অনুসন্ধান, কাজ নিশ্চিত করার পরে সংরক্ষণ, তুলনা এবং খোলা সেশনে এজেন্সি ও ভূমিকা প্রত্যাহার পরীক্ষা করা হয়েছে। |
| কম্পাইল ও পর্যালোচনা | স্থানীয় Next.js production build, TypeScript, ৩৪টি পরিবর্তিত কোড ফাইলে ESLint ও Git-এর whitespace যাচাই পাস। |

মূল চেকআউটে `main`-এর কমিট `f11fd7d2d8d5f8d74a5e1c6653d8aeabb3f38d40`। Sprint শুরুর আগে ও পরে tracked ও staged অবস্থা এবং ১,৪৫৩টি untracked entry এক। Untracked তালিকা ও বিষয়বস্তুর যাচাই-হ্যাশ `84c072ddd419bbdf4d39985ba83b490381801de09d513f92785ba72c38d0f066`। Sprint 11 ও 12-এর শাখা, কমিট ও মাইগ্রেশন এবং Batch 01-এর reference সংরক্ষিত।

## পরিবর্তিত ফাইল

- `handoff/batch-02-sprint-13/README.md`
- `src/app/api/auth/session/route.ts`
- `src/app/api/central/assignments/route.ts`
- `src/app/api/central/tasks/status/route.ts`
- `src/app/api/central/workspace/route.ts`
- `src/app/auth/callback/route.ts`
- `src/app/central/page.tsx`
- `src/app/management/agencies/access-control/page.tsx`
- `src/app/robots.ts`
- `src/components/auth/WorkspaceSessionBoundary.tsx`
- `src/components/central-dashboard/CentralDashboard.tsx`
- `src/components/central-dashboard/CentralSections.tsx`
- `src/components/central-dashboard/central-dashboard.module.css`
- `src/components/central-dashboard/central-ui.ts`
- `src/components/central-dashboard/use-central-data.ts`
- `src/components/market/LegacyWidgets.tsx`
- `src/components/website-chat/WebsiteChat.tsx`
- `src/lib/access-control/server.ts`
- `src/lib/central-dashboard/data-company-report.ts`
- `src/lib/central-dashboard/data-contract.ts`
- `src/lib/central-dashboard/data.ts`
- `src/lib/central-dashboard/server.ts`
- `src/lib/companies/access.ts`
- `src/lib/companies/ayman-host-routing.ts`
- `src/lib/security/policy.ts`
- `src/lib/security/session-persistence.ts`
- `src/lib/security/workspace-routing.ts`
- `supabase/migrations/20261123202357_sprint13_central_dashboard.sql`
- `supabase/rollbacks/20261123202357_sprint13_central_dashboard.sql`
- `tests/browser/sprint13-central.browser.mjs`
- `tests/fixtures/central-loopback.cjs`
- `tests/fixtures/sprint13-central.mjs`
- `tests/security/auth-local.test.mjs`
- `tests/security/central-agency-business.test.mjs`
- `tests/security/sprint13-central-api.test.mjs`
- `tests/security/sprint13-central-database.test.mjs`
- `tests/security/sprint13-central-entry.test.mjs`
- `tests/security/sprint13-central-ui.test.mjs`

**পরবর্তী কাজ** — Sprint 14 · Agency Admin Dashboard। ভিত্তি হবে এই Sprint-এর যাচাইকৃত কমিট।
