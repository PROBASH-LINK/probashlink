# Sprint 12 · Master Admin Dashboard

**স্থানীয় গ্রহণযোগ্যতা পাস।** ২৪ নভেম্বর ২০২৬। ড্যাশবোর্ডের স্বাভাবিক প্রবেশপথ `/admin`। শাখা `codex/batch-02-sprint-12-master-dashboard`। ভিত্তি Sprint 11 কমিট `e0418013afc37915677683b08423c414e9a22fc0`, ট্রি `fe1e4827ccbfe06e275f695132ccd8eca4fdd072`।

## ব্যবহার ও কর্তৃত্ব

| বিভাগ | সংযুক্ত কার্যক্রম |
| --- | --- |
| Executive overview | এজেন্সি রেজিস্ট্রি, সক্রিয় ভূমিকা, পাঁচ এজেন্সির নিজস্ব রিপোর্টে স্টাফ, পাসপোর্ট, মেডিকেল, ভিসা, ফ্লাইট, বকেয়া ফলোআপ ও রসিদ। অনুপলব্ধ উৎসের জন্য পরিমাণ অজানা দেখায়। |
| Agencies | পৃষ্ঠাভিত্তিক অনুসন্ধান, বিস্তারিত, বর্তমান অ্যাক্সেস, পরিণাম দেখে নিশ্চিত করে স্থগিত বা সক্রিয়করণ। সিদ্ধান্ত Sprint 11-এর agency grants নিয়ন্ত্রণ করে। ব্যবসার মালিকানা, বিপণনের অনুমোদন ও লিড রাউটিং পৃথক। |
| Users & permissions | যাচাইকৃত অ্যাকাউন্ট অনুসন্ধান, সাতটি ভূমিকা, অ্যাসাইনমেন্ট, মেয়াদ, কার্যকর অনুমতি এবং পরিবর্তনের আগের ও পরের মান। Central Admin-এর চতুর্থ সক্রিয় এজেন্সি ডেটাবেসেই প্রত্যাখ্যাত হয়। অতিরিক্ত Master প্রদান ও প্রত্যাহার মূল যাচাইকৃত মালিকের অধিকার। |
| Approvals | বিদ্যমান স্থানীয় onboarding ইনবক্সের আবেদনে প্রমাণসহ চূড়ান্ত সিদ্ধান্ত। আবেদন অনুমোদন ও এজেন্সি অ্যাক্সেস সক্রিয়করণ আলাদা কাজ। রসিদ ও রিমোট স্টাফের জন্য বিদ্যমান কর্তৃত্বাধীন ওয়ার্কফ্লো ব্যবহৃত হয়। |
| Audit | অপরিবর্তনীয় Sprint 11 grant history ও Sprint 12 agency lifecycle history থেকে actor, সময়, scope, ফল, অনুমতির পরিবর্তন এবং নথিভুক্ত প্রত্যাখ্যান দেখা যায়। |
| System & integrations | কেন্দ্রীয় রেজিস্ট্রির উত্তর, এজেন্সিভিত্তিক রিপোর্ট, অফিশিয়াল Meta API-ভিত্তিক চ্যানেলের পর্যবেক্ষণ, ওয়ার্কার কিউ ও মেডিকেল ব্রাউজারের উপস্থিতি। ডকুমেন্টের অনুমতি সংশ্লিষ্ট রেকর্ডে যাচাই হয়। |

`/api/auth/session` এবং খোলা প্ল্যাটফর্ম ড্যাশবোর্ডের সেশন পুনর্যাচাই একই Sprint 11 Master পরিচয় অনুসরণ করে। এজেন্সির সদস্যপদ ছাড়া Master প্রবেশ করতে পারেন। পুরোনো ডোমেইনের তথ্য পড়ার জন্য তার নিজস্ব verified organization/staff binding প্রয়োজন। `/api/master/administration` ও `/api/master/operations-overview` প্রতিটি সংবেদনশীল অনুরোধের কর্তৃত্ব যাচাই করে। পুরোনো সংস্করণ দেখে পাঠানো পরস্পরবিরোধী পরিবর্তন প্রত্যাখ্যাত হয়। একই সফল অনুরোধ পুনরায় পাঠালে দ্বিতীয় পরিবর্তন তৈরি হয় না।

## স্থানীয় যাচাই

- মূল acceptance ও সংশ্লিষ্ট রিগ্রেশন **১৮০/১৮০**। অতিরিক্ত legacy Master workspace, caller, access ও UI **২২/২২**। মোট **২০২/২০২**, বাদ পড়া পরীক্ষা শূন্য। এতে পাঁচ এজেন্সির demo, সাত ভূমিকা, ভূমিকা ও এজেন্সি প্রত্যাহার, tenant ও Finance isolation, সরাসরি API অস্বীকৃতি, অডিট সুরক্ষা এবং native PostgreSQL সমসাময়িক লেনদেন রয়েছে।
- অতিরিক্ত suite-এর চারটি পরীক্ষা Sprint 11 ভিত্তিতেও একই module-loader ত্রুটিতে থেমেছিল। বিদ্যমান test fixture-এ আসল passport-demo ও তার configuration module যুক্ত করার পর পুরোনো assertions সহ চারটিই পাস করেছে।
- Chromium-এ ১৩টি পরীক্ষা। ডেস্কটপ ১৩৬৬×৮৪০ এবং মোবাইল ৩৯০×৮৪৪। বাস্তব Next.js রুট ও disposable PostgreSQL-compatible PGlite ব্যবহার করে নিশ্চিতকরণ, SQL read-back, মোবাইল অডিট এবং Master অ্যাক্সেস প্রত্যাহারের পর খোলা পৃষ্ঠা থেকে লগইনে ফেরা যাচাই হয়েছে। Auth ও PostgREST-এর নেটওয়ার্ক প্রান্ত ছিল loopback fixture।
- Next route type generation, পূর্ণ TypeScript, পরিবর্তিত TypeScript/JavaScript-এর ESLint এবং Git whitespace checks পাস।
- প্রমাণ ও চূড়ান্ত কমিটের তালিকা রয়েছে `/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/batch-02-sprint-12-20261124`-এ।

পুনরায় SQL পরীক্ষা চালানোর সময় স্থানীয় PostgreSQL binary directory ও `pg` client module যথাক্রমে `PROBASH_TEST_PG_BIN` এবং `PROBASH_TEST_PG_CLIENT` দিয়ে দিন। এই রানটিতে উভয় native concurrency পরীক্ষা চালানো হয়েছে।

## মাইগ্রেশন ও সীমা

Sprint 11-এর `20261123190837_sprint11_access_control.sql`-এর পরে কেন্দ্রীয় Sprint 12 মাইগ্রেশন `20261123193546_sprint12_master_dashboard.sql` প্রয়োজন। পুরোনো grant ও তিন-এজেন্সির লেনদেন পুনর্ব্যবহার করা হয়েছে। মাইগ্রেশন ও rollback শুধু disposable test database-এ চালানো হয়েছে। মূল পরিবেশে প্রয়োগ ও প্রকাশ পৃথক অনুমোদনের বিষয়।

ভবিষ্যৎ rollback-এর জন্য প্রথমে Sprint 12 writer বন্ধ করে আগের অ্যাপ সংস্করণ ফিরিয়ে আনতে হবে। একই নামের reviewed rollback SQL নতুন RPC-গুলোর execution প্রত্যাহার করে ও Sprint 11 context পুনঃস্থাপন করে। নিষ্ক্রিয় এজেন্সির সমতুল্য সুরক্ষা নিশ্চিত না হওয়া পর্যন্ত rollback থামে। অডিট ও grant-এর ইতিহাস সংরক্ষিত থাকে।

কেন্দ্রীয় রেজিস্ট্রি পূর্ণ তালিকা দেয়। পাঁচটি এজেন্সির রিপোর্ট adapter আছে। বিকল্প উৎসহীন এজেন্সি বা অসম্পূর্ণ Finance রিপোর্টে কোনো সম্মিলিত অঙ্ক দেখানো হয় না। Hosted onboarding inbox, সব এজেন্সির সম্মিলিত টিম সংখ্যা, সামগ্রিক API ব্যর্থতার সংখ্যা এবং সব ডকুমেন্টের একক স্বাস্থ্য-রিপোর্ট এই ভিত্তিতে অনুপলব্ধ। Master কর্তৃত্ব নতুন স্বাধীন এজেন্সির মালিকানা স্থানান্তর করে না।

## উৎস সংরক্ষণ

প্রাথমিক শাখা `main` রয়েছে `f11fd7d2d8d5f8d74a5e1c6653d8aeabb3f38d40`। এর tracked tree ও index `36a44eba5db41c3b7253687253b61c980a0ec5ba`। আগে ও পরে ১,৪৫৩টি untracked entry ও তাদের সম্মিলিত SHA-256 `84c072ddd419bbdf4d39985ba83b490381801de09d513f92785ba72c38d0f066` অভিন্ন। Sprint 11-এর tracked tree, index এবং একমাত্র untracked symlink-ও অভিন্ন। Batch 01 শাখা `6270e1c336ffdd840bed3b604750d1b1f253997f`-এ আছে।

## পরিবর্তিত ফাইল

- `handoff/batch-02-sprint-12/README.md`
- `src/app/admin/page.tsx`
- `src/app/api/auth/profile/route.ts`
- `src/app/api/auth/session/route.ts`
- `src/app/api/master/administration/route.ts`
- `src/app/api/master/operations-overview/onboarding/route.ts`
- `src/app/api/master/operations-overview/route.ts`
- `src/components/auth/WorkspaceSessionBoundary.tsx`
- `src/components/master-dashboard/MasterAccessAdministration.tsx`
- `src/components/master-dashboard/MasterControlCenter.tsx`
- `src/components/master-dashboard/MasterDashboard.tsx`
- `src/components/master-dashboard/MasterOperationalOverview.tsx`
- `src/components/master-dashboard/MasterPlatformWorkspace.tsx`
- `src/components/master-dashboard/master-access-administration.module.css`
- `src/components/master-dashboard/master-access-copy.ts`
- `src/components/master-dashboard/master-operational-overview.module.css`
- `src/components/master-dashboard/master-platform.module.css`
- `src/lib/access-control/administration-read.ts`
- `src/lib/access-control/administration.ts`
- `src/lib/access-control/master-dashboard.ts`
- `src/lib/access-control/server.ts`
- `src/lib/marketplace/local-partner-intake.mjs`
- `src/lib/master-dashboard/local-onboarding.ts`
- `src/lib/master-dashboard/management-operations.ts`
- `src/lib/master-dashboard/operational-summary.ts`
- `src/lib/master-dashboard/platform-sections.ts`
- `src/lib/security/master-owner.ts`
- `src/lib/security/session-persistence.ts`
- `supabase/migrations/20261123193546_sprint12_master_dashboard.sql`
- `supabase/rollbacks/20261123193546_sprint12_master_dashboard.sql`
- `tests/fixtures/sprint12-master.mjs`
- `tests/security/bound-workspace-route-fixture.mjs`
- `tests/security/sprint12-master-administration.test.mjs`
- `tests/security/sprint12-master-database.test.mjs`
- `tests/security/sprint12-master-entry.test.mjs`
- `tests/security/sprint12-master-operations.test.mjs`

**পরবর্তী কাজ** — Sprint 13 · Central Admin Dashboard। Sprint 11-এর যাচাইকৃত Central পরিচয় ও সর্বোচ্চ তিনটি সক্রিয় এজেন্সির সীমা ব্যবহার করতে হবে।
