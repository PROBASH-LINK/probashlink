# Sprint 15 · Unified Staff Dashboard

কাজের শাখা `codex/batch-02-sprint-15-unified-staff-dashboard`। ওয়ার্কট্রি `/Users/miraj/Projects/probashlink-batch-02-sprint-15`। ভিত্তি Sprint 14-এর `f2ad372156e57e41f4151c2d9527ad3d6d4d5905`।

## ব্যবহার ও কার্যকর অনুমতি

সাইন-ইনের পর তিনটি স্টাফ ভূমিকাই `/staff-dashboard` ব্যবহার করে। একাধিক স্টাফ grant থাকলে ব্যবহারকারী ভূমিকা ও এজেন্সি নির্বাচন করেন। একই অ্যাকাউন্টে সিনিয়র ভূমিকা থাকলে আগের role picker ও Master প্রবেশপথ বহাল। প্রতিটি protected API বর্তমান পরিচয় ও নির্দিষ্ট grant আবার যাচাই করে। ব্রাউজারে পরিচয়, ভূমিকা বা এজেন্সি বদলালে পুরোনো তালিকা সরিয়ে নতুন ডেটা চাওয়া হয়।

| ভূমিকা | দেখা যায় | পরিবর্তনের শর্ত |
| --- | --- | --- |
| Finance Staff | নিজের অর্পিত পাসপোর্টের রসিদ, অনুমোদিত জমা, যাচাইযোগ্য বকেয়া, আর্থিক রিপোর্ট, ব্যক্তিগত কাজ ও কার্যক্রম। | AL ISLAH-এর সক্রিয় মূল cash writer, যাচাইকৃত native collector, একই এজেন্সির নির্দিষ্ট পাসপোর্ট ও cash account প্রয়োজন। বকেয়ার চেয়ে কম আংশিক নগদ Visa Payment পোস্ট করার আগে create, verify ও approve তিনটি অনুমতি এবং ব্যবহারকারীর নিশ্চিতকরণ লাগে। |
| Operations Staff | অর্পিত রেকর্ডের Passport, Visa, Medical, BMET, Flight, Iqama, নথির অবস্থা, অনুপস্থিত স্ক্যান, নিজের কাজ ও কার্যক্রম। | নিজের অর্পিত কাজের অবস্থা ও ফলো-আপ বদলাতে view এবং edit লাগে। নথি খুলতে বর্তমান document grant, record binding ও পুরোনো document gateway-এর অনুমতি লাগে। মূল AL Operations writer ও প্রয়োজনীয় guard চালু থাকলে এবং কেন্দ্রীয় নিয়ন্ত্রণ আলাদাভাবে কাজটি পরিচালনা না করলে Medical ও Flight-এর সীমিত চলমান ধাপ হালনাগাদ করা যায়। |
| Team Leader | অনুমোদিত দলের সদস্য, দলের কাজ ও মেয়াদোত্তীর্ণ ফলো-আপ, সদস্যভিত্তিক খোলা, মেয়াদোত্তীর্ণ ও সম্পন্ন কাজের সংখ্যা, আবেদনকারীর সীমিত অবস্থা, দলের ও নিজের কার্যক্রম। | নিজের অর্পিত কাজ সাধারণ task writer দিয়ে বদলানো যায়। দলের রাউটিংয়ের বিদ্যমান ব্যবস্থা দায়িত্ব দেয়। হাতে পুনর্বণ্টনের জন্য যাচাইকৃত team-scoped writer প্রয়োজন। |

আর্থিক অনুমতিগুলি স্বতন্ত্র। `finance.view`, `finance.receipt.view`, `finance.receipt.create`, `finance.receipt.edit`, `finance.payment.view`, `finance.payment.verify`, `finance.payment.approve`, `finance.adjustment.create`, `finance.export` এবং `finance.report.view` প্রত্যেকটির আলাদা কাজ। পাঁচটি নতুন key অনুমতির সর্বোচ্চ সীমায় যোগ করা হয়েছে। কোনো অ্যাকাউন্টে অনুমতি seed করা হয়নি। রসিদ সম্পাদনা, পৃথক পেমেন্ট যাচাই বা অনুমোদন, সমন্বয় ও export করার standalone writer এই ড্যাশবোর্ডে যুক্ত হয়নি।

## ডেটা, লেখার সীমা ও প্রস্তুত SQL

- Context, workspace, task status, task follow-up, receipt options, receipt create, document-by-ID, workflow options ও workflow update মিলিয়ে নয়টি স্থানীয় API handler। প্রত্যেকটি caller-bound PostgreSQL বা সংশ্লিষ্ট বিদ্যমান gateway ব্যবহার করে।
- নিজস্ব কাজের মূল উৎস marketplace inquiry। কাজ সম্পন্ন করা অথবা ঢাকার সময়ে follow-up নির্ধারণ ও সরানোর সময় বর্তমান assignee, agency, version, revision, write rollout ও explicit confirmation পরীক্ষা হয়। ব্যবহারকারীর ব্যক্তিগত নোট অক্ষত থাকে।
- ঐতিহাসিক AL ISLAH রেকর্ডে verified membership, নির্ভরযোগ্য staff mapping ও রেকর্ডের agency ownership মিলতে হয়। দলের ক্ষেত্রে অনুমোদিত remote roster, তার leader এবং member-specific রেকর্ড সম্পর্কের প্রমাণ লাগে। অপর এজেন্সির জন্য একই local ID বা নাম দিয়ে সম্পর্ক ধরে নেওয়া হয় না।
- Operations writer কেবল নিজের যাচাইকৃত রেকর্ডে Medical-এর IN-PROGRESS বা UNDER REVIEW এবং Flight-এর BOOKING গ্রহণ করে। বর্তমান ধাপ, রেকর্ডের revision, read ও edit grant এবং মূল Operations পরিচয় যাচাই হয়। কেন্দ্রীয় নিয়ন্ত্রণ সক্রিয় থাকলে পরিবর্তন সংশ্লিষ্ট মূল কর্মপ্রবাহে করতে হয়। FIT/UNFIT, visa DONE, BMET COMPLETE ও ticket ISSUE এই নতুন লেখা-পথে গ্রহণ করা হয় না।
- নথির তালিকা থেকে কেবল রেকর্ড-নির্দিষ্ট gateway খোলে। মূল file reference ও signed URL সার্ভারে থাকে। নথির bytes পাঠানোর আগে file type, size, বর্তমান grant ও mapping আবার পরীক্ষা হয়।
- AL ISLAH-এর মূল writer রসিদ ও পেমেন্ট অনুমোদিত হিসেবেই একই transaction-এ পোস্ট করে। রেকর্ড, টাকা, cash account, idempotency key, revision ও অডিট যাচাই হয়। চূড়ান্ত বকেয়া নিষ্পত্তি বা referral-যুক্ত পাসপোর্টে জমা দিলে কমিশন বা অন্য ব্যক্তির পাওনা বদলাতে পারে। সেগুলি বিদ্যমান collector workflow-এ করতে হয়। অন্য প্রতিষ্ঠানের writer-এর সঙ্গে একই transaction-এ রেকর্ডের অধিকার প্রমাণ করা যায়নি। ওই পথে রসিদ তৈরি অনুপলব্ধ।
- Sprint 11–14-এর পরে প্রথমে `supabase/migrations/20261123211408_sprint15_staff_dashboard.sql` প্রযোজ্য। এতে স্টাফের পরিচয়, কাজ, দল, নথি ও রসিদের রেকর্ডভিত্তিক SQL ইন্টারফেস আছে। এর ওপর নির্ভর করে `supabase/migrations/20261123212403_sprint15_operations_transitions.sql`। দ্বিতীয়টি মূল AL Operations writer, audit ও workflow trigger মেলাতে পারলে সীমিত Medical ও Flight পরিবর্তন দেয়।
- দুই migration-এর বিপরীত পরিবর্তন একই নামের `supabase/rollbacks/` ফাইলে আছে। অনুমোদিত rollback-এ দ্বিতীয়টির পর প্রথমটি চালাতে হবে। এই স্প্রিন্টে SQL কেবল disposable স্থানীয় ডেটাবেসে চালানো হয়েছে। প্রোডাকশন SQL ও প্রকাশের জন্য পৃথক অনুমোদন প্রয়োজন।

## যাচাই পুনরায় চালানো

Node-এর test runner-এ `tests/security/sprint15-*.test.mjs` চালান। ইতিবাচক cash-posting পরীক্ষার জন্য `SPRINT15_RECEIPT_SOURCE`-এ পর্যালোচিত ৯ নভেম্বরের receipt release-এর `db` directory দিন। পরীক্ষা সংরক্ষিত SHA-256 মেলানোর পরই স্থানীয় PostgreSQL-এ সেই writer ব্যবহার করে। নতুন করে writer বাস্তবায়ন করা হয়নি। সমসাময়িক পরীক্ষার জন্য স্বতন্ত্র PostgreSQL binary ও client প্রয়োজন।

ঐতিহাসিক Operations writer ও trigger সংজ্ঞার স্থানীয় আর্কাইভ যাচাইয়ের জন্য `SPRINT15_OPERATIONS_SOURCE`-এ সেই আর্কাইভগুলির মূল `output` directory দিন। আর্কাইভে বর্তমান গ্রাহকের রেকর্ড পরীক্ষার input হিসেবে নেওয়া হয় না।

ব্রাউজারের entry point `tests/browser/sprint15-staff.browser.mjs`। Synthetic Auth session ও disposable database একই মেশিনে চলে। ব্রাউজারে `SPRINT15_CHROME`, `SPRINT15_PLAYWRIGHT`, আর build-এর সঙ্গে মিল রেখে `DASHBOARD_TEST_API_PORT` ও `DASHBOARD_TEST_APP_PORT` ব্যবহার করুন।

## স্থানীয় গ্রহণযোগ্যতা ও প্রমাণ

- ৪৩টি নির্বাচিত স্টাফ, ব্যবসায়িক ও আগের স্প্রিন্টের test file-এ ৩২৯/৩২৯ পরীক্ষা পাস। বাদ পড়েছে ০। সম্পূর্ণ TypeScript, ৪৯টি পরিবর্তিত কোড ও টেস্ট ফাইলের ESLint, Git whitespace check এবং Next.js 16.4.6-এর স্থানীয় production build পাস।
- চূড়ান্ত build-এ Staff ১২/১২, Agency Admin ১০/১০ ও Central Admin ১১/১১ ব্রাউজার চেক পাস। পাঁচটি ডেমোর আলাদা এজেন্সি শিরোনাম ও নেভিগেশন যাচাই হয়েছে। Staff-এর ব্রাউজার পরীক্ষায় ১৩৬৬×৮৪০ ডেস্কটপ ও ৩৯০×৮৪৪ মোবাইল, বাংলা মেনু, role ও agency বদল, নিজের কাজের follow-up, নগদ রসিদ, Medical পরিবর্তন ও পরবর্তী অনুরোধে access প্রত্যাহার ছিল।
- ১০৬টি কৃত্রিম এজেন্সির পরীক্ষায় ৪,৩৪৩টি ভিন্ন এজেন্সির একই রকম দেখতে রেকর্ডের মধ্যে কর্মীর নিজের ৪৩টি রেকর্ড ২০, ২০ ও ৩ করে ফেরত এসেছে। একই ID-র অন্য রেকর্ড, অন্য এজেন্সি, অর্পণহীন দল, সরাসরি senior API ও মেয়াদোত্তীর্ণ প্রবেশাধিকার প্রত্যাখ্যাত হয়েছে।
- অস্থায়ী PostgreSQL-এ একই পরিচয়সূচক দিয়ে পুনরায় রসিদ পাঠালে একটি রসিদ ও তার লেজার পোস্ট হয়েছে। পৃথক অনুরোধে একই পুরোনো revision ব্যবহার করলে একটি পরিবর্তন গ্রহণ করা হয়েছে। নথির কৃত্রিম signed gateway-তে বৈধ PDF এবং রেকর্ড বদল বা অনুমতি প্রত্যাহারের পর access denial যাচাই হয়েছে। লাইভ Storage বা বাস্তব লেনদেন পরীক্ষার অংশ ছিল না।
- মূল checkout-এর `main` কমিট `f11fd7d2d8d5f8d74a5e1c6653d8aeabb3f38d40`। তার tracked tree ও index `36a44eba5db41c3b7253687253b61c980a0ec5ba`। ১,৪৫৩টি untracked entry-র সম্মিলিত fingerprint `84c072ddd419bbdf4d39985ba83b490381801de09d513f92785ba72c38d0f066`। Sprint 11–14-এর worktree ও Batch 01 শাখার আগের অবস্থার সঙ্গেও মিলেছে।
- Sprint 15 স্থানীয়ভাবে গৃহীত। Production readiness যাচাইয়ের জন্য অনুমোদিত পরিবেশে migration, মূল writer, agency mapping ও Storage পরীক্ষা করতে হবে। পরবর্তী পরিকল্পিত কাজ Sprint 16 — Marketing Dashboard।

## পরিবর্তিত ফাইল

৩৮টি নতুন এবং ১৭টি সংশোধিত ফাইল। কমিটের পথগুলি নিচে আছে।

- `handoff/batch-02-sprint-15/README.md`
- `src/app/api/auth/session/route.ts`
- `src/app/api/staff-dashboard/context/route.ts`
- `src/app/api/staff-dashboard/documents/[id]/route.ts`
- `src/app/api/staff-dashboard/receipts/create/route.ts`
- `src/app/api/staff-dashboard/receipts/options/route.ts`
- `src/app/api/staff-dashboard/tasks/followup/route.ts`
- `src/app/api/staff-dashboard/tasks/status/route.ts`
- `src/app/api/staff-dashboard/workflow/options/route.ts`
- `src/app/api/staff-dashboard/workflow/update/route.ts`
- `src/app/api/staff-dashboard/workspace/route.ts`
- `src/app/auth/callback/route.ts`
- `src/app/management/agencies/access-control/page.tsx`
- `src/app/robots.ts`
- `src/app/staff-dashboard/page.tsx`
- `src/components/auth/WorkspaceSessionBoundary.tsx`
- `src/components/market/LegacyWidgets.tsx`
- `src/components/staff-dashboard/ProcessingUpdate.tsx`
- `src/components/staff-dashboard/ReceiptCreation.tsx`
- `src/components/staff-dashboard/StaffActions.tsx`
- `src/components/staff-dashboard/StaffWorkspace.tsx`
- `src/components/staff-dashboard/UnifiedStaffDashboard.tsx`
- `src/components/staff-dashboard/presentation.ts`
- `src/components/staff-dashboard/staff-dashboard.module.css`
- `src/components/website-chat/WebsiteChat.tsx`
- `src/lib/access-control/registry.ts`
- `src/lib/access-control/server.ts`
- `src/lib/companies/ayman-host-routing.ts`
- `src/lib/security/policy.ts`
- `src/lib/security/session-persistence.ts`
- `src/lib/security/workspace-routing.ts`
- `src/lib/staff-dashboard/contract.ts`
- `src/lib/staff-dashboard/data-finance.ts`
- `src/lib/staff-dashboard/data-http.ts`
- `src/lib/staff-dashboard/data-workflow.ts`
- `src/lib/staff-dashboard/data.ts`
- `src/lib/staff-dashboard/server.ts`
- `supabase/migrations/20261123211408_sprint15_staff_dashboard.sql`
- `supabase/migrations/20261123212403_sprint15_operations_transitions.sql`
- `supabase/rollbacks/20261123211408_sprint15_staff_dashboard.sql`
- `supabase/rollbacks/20261123212403_sprint15_operations_transitions.sql`
- `tests/browser/sprint15-staff.browser.mjs`
- `tests/fixtures/dashboard-browser.mjs`
- `tests/fixtures/dashboard-entry.mjs`
- `tests/fixtures/sprint15-operations-writer.mjs`
- `tests/fixtures/sprint15-receipt-writer.mjs`
- `tests/fixtures/sprint15-staff.mjs`
- `tests/security/access-control-policy.test.mjs`
- `tests/security/auth-local.test.mjs`
- `tests/security/sprint15-operations-writer.test.mjs`
- `tests/security/sprint15-receipt-writer.test.mjs`
- `tests/security/sprint15-staff-api.test.mjs`
- `tests/security/sprint15-staff-database.test.mjs`
- `tests/security/sprint15-staff-entry.test.mjs`
- `tests/security/sprint15-staff-ui.test.mjs`
