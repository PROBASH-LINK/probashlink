# Sprint 14 · Agency Admin Dashboard

শাখা `codex/batch-02-sprint-14-agency-dashboard`। নিবেদিত ওয়ার্কট্রি `/Users/miraj/Projects/probashlink-batch-02-sprint-14`। ভিত্তি Sprint 13 কমিট `af8825d179f7dd57f6041f24c13c1275594a680e`। ড্যাশবোর্ডের ঠিকানা `/agency-admin`, ব্যক্তিগত কর্মী-আমন্ত্রণের ঠিকানা `/agency-invitations`।

## পরিচয় ও এজেন্সি

প্রতিটি অনুরোধে বর্তমান Auth পরিচয়, সেশন, Sprint 11-এর কার্যকর role ও agency grant এবং Sprint 12-এর agency lifecycle যাচাই হয়। Sprint 11-এর `s11_single_own_agency` সীমা অনুসারে Agency Admin-এর একটি সক্রিয় এজেন্সি থাকে। অস্পষ্ট বা একাধিক Agency Admin ম্যাপিংয়ে প্রবেশ বন্ধ হয়। একাধিক পৃথক ভূমিকায় সাধারণ সাইন-ইন থেকে বর্তমান ভূমিকা বেছে নেওয়া যায়। এজেন্সির আইনগত মালিকানা, Master বা Central ক্ষমতা স্বাধীনভাবে যাচাই করতে হয়।

## চালু মডিউল

| বিভাগ | আচরণ ও কর্তৃত্ব |
| --- | --- |
| Overview | নিজস্ব এজেন্সির যাচাইকৃত নিয়োগ, কর্মী, ফলো-আপ, Finance ও আমন্ত্রণের সূচক। কর্মীর উত্তরের অপেক্ষায় থাকা আমন্ত্রণ এবং বর্তমান অ্যাডমিনের চূড়ান্ত অনুমোদনের অপেক্ষায় থাকা গৃহীত আমন্ত্রণ আলাদা দেখা যায়। লোডিং, যাচাইকৃত শূন্য, অনুমতি প্রত্যাখ্যান ও অনুপলব্ধ উৎসের আলাদা উপস্থাপন। |
| Staff | কর্মী অনুসন্ধান, অবস্থা ও কাজের চাপ, কার্যকর অনুমতি, আমন্ত্রণ, ভূমিকা সক্রিয়করণ, অনুমতি সম্পাদনা, স্থগিতকরণ ও প্রত্যাহার। |
| Recruitment | লিড, ইনকোয়ারি, পাসপোর্ট, ইন্টারভিউ, ভিসা, মেডিকেল, BMET, ফ্লাইট, ইকামা ও ডকুমেন্টের অবস্থা। মূল AL ISLAH উৎসে ক্যালেন্ডারে বৈধ তারিখসহ ইন্টারভিউ গণনা করা হয়। রেফারেল, কমিশন, মেডিকেল ফল ও অবৈধ তারিখ বাদ যায়। সংখ্যা দেখতে `report.view` ও বিস্তারিত তালিকা দেখতে অতিরিক্ত `passport.view` লাগে। ব্যক্তিগত নোট, পূর্ণ পাসপোর্ট বা নথির URL সারসংক্ষেপে আসে না। |
| Finance | `finance.receipt.view` এবং `finance.report.view` আলাদা। উৎস থাকলে রসিদের ইতিহাস, জমার অবস্থা, অনুমোদিত পরিমাণ ও সমর্থিত বকেয়া দেখা যায়। THAWABET-এর বিকল্প রসিদপথে একই ব্যবহারকারীর নিজস্ব company owner/admin পরিচয়ও যাচাই হয়। Finance এখানে পড়ার জন্য। |
| Tasks | দায়িত্বপ্রাপ্ত কর্মী, নির্ধারিত কাজ, কাজের চাপ ও সময়-পেরোনো ফলো-আপ। বর্তমান assignee, write rollout, এজেন্সি, নির্দিষ্ট রেকর্ড, অনুমতি ও revision মিললে নিশ্চিতকরণের পর বিদ্যমান ব্যবসায়িক RPC দিয়ে status বদলায়। বর্তমান রাউটিং ব্যবস্থা দায়িত্ব নির্ধারণ করে। |
| Communications | Official Meta রিডারের নির্ধারিত ইনকোয়ারিতে inbound/outbound অবস্থা ও নথিভুক্ত ডেলিভারি। এটি ওই কর্মীর সর্বশেষ ২০০টি বার্তার পরিসর। মেসেজের পাঠ্য, যোগাযোগের বিবরণ ও provider ID গোপন থাকে। |
| Reports & activity | অনুমোদিত নিজস্ব এজেন্সির রিপোর্ট, উৎস যাচাইয়ের সময়, কর্মী ও কাজের সূচক, এবং প্রাসঙ্গিক কার্যক্রমের ইতিহাস। স্বাধীন native report ব্যবহারে এজেন্সি, ব্যবহারকারী ও native সদস্যপদ আবার যাচাই হয়। |
| Agency settings | এজেন্সির প্রকাশনা প্রোফাইল, নিবন্ধন ও যাচাইকৃত inquiry routing অবস্থা দেখা যায়। সমর্থিত staff configuration পরিবর্তনের পথ Staff বিভাগ। সামগ্রিক রাউটিং ও provider configuration-এর নিয়ন্ত্রণ তাদের বিদ্যমান কর্তৃপক্ষের কাছে থাকে। |

## কর্মী-আমন্ত্রণ ও Sprint 15

১. Master নির্দিষ্ট এজেন্সির Agency Admin-কে আলাদাভাবে `staff.view` এবং প্রয়োজনমতো `staff.access.assign` বা `staff.access.revoke` দেন। মাইগ্রেশন নিজে কোনো grant দেয় না।

২. Agency Admin নিজের এজেন্সির পরিচয়-যাচাইকৃত রোস্টার থেকে কর্মী ও একটি staff role নির্বাচন করে আমন্ত্রণ নিশ্চিত করেন। কর্মী `/agency-invitations`-এ নিজের অ্যাকাউন্ট থেকে গ্রহণ বা প্রত্যাখ্যান করেন। আমন্ত্রণের মেয়াদ সর্বোচ্চ সাত দিন এবং সংশ্লিষ্ট কর্তৃত্বের মেয়াদের মধ্যে সীমিত।

৩. আমন্ত্রণদাতা একই রেকর্ড খুলে অনুমতিগুলো পর্যালোচনা ও নিশ্চিত করেন। প্রাপকের ভূমিকার সীমা এবং দাতার কার্যকর অনুমতির ভেতরেই grant তৈরি হয়। বিদ্যমান অধিকার কমাতে পৃথক revoke অনুমতি লাগে। স্টাফ রোস্টারের পরিচয় বদলানো বা স্থগিত হলে পূর্বের অর্পিত grant পরবর্তী যাচাইয়ে বন্ধ হয়। অনুরোধ পুনরায় এলে অডিট ও grant একই থাকে এবং পুরোনো revision দিয়ে পরের পরিবর্তন মুছে ফেলা যায় না।

অ্যাপের আমন্ত্রণটি আগে থেকে যাচাইকৃত কর্মীর জন্য। নতুন Auth অ্যাকাউন্ট তৈরি ও ইমেইল পাঠানো বিদ্যমান Master provisioning প্রক্রিয়ার দায়িত্ব। Finance Staff, Operations Staff ও Team Leader-এর গন্তব্য আগের shared Staff Dashboard চুক্তিতে আছে। Sprint 15 এই চুক্তির ওপর UI তৈরি করবে।

## API, মাইগ্রেশন ও প্রত্যাবর্তন

- `GET /api/agency-admin/context` ও `GET /api/agency-admin/workspace` বর্তমান পরিচয় এবং নির্বাচিত মডিউলের অনুমোদিত রেকর্ড ফেরায়।
- `GET /api/agency-admin/staff/member`, `POST /api/agency-admin/staff/invite` ও `POST /api/agency-admin/staff/access` রোস্টারে নির্দিষ্ট কর্মীর জন্য প্রযোজ্য। `GET|POST /api/agency-admin/invitations` কেবল আগত ব্যক্তিগত আমন্ত্রণের জন্য।
- `POST /api/agency-admin/tasks/status` বিদ্যমান task writer ব্যবহার করে। সংবেদনশীল পরিবর্তনে যথাযথ origin, স্পষ্ট confirmation এবং লেনদেনের ভেতরে পুনর্যাচাই প্রয়োজন।
- ক্রম `20261123190837_sprint11_access_control` → `20261123193546_sprint12_master_dashboard` → `20261123202357_sprint13_central_dashboard` → `20261123205412_sprint14_agency_dashboard`। ইনভাইটের নিজস্ব ইতিহাস থাকে। কার্যকর কর্মী অনুমতির একমাত্র উৎস Sprint 11-এর grant।
- কোনো ভবিষ্যৎ rollback-এর আগে Master-কে সক্রিয় Sprint 14 grant ও দুটি নতুন ক্ষমতার অবস্থা যাচাই করে প্রত্যাহার করতে হবে। অন্যথায় rollback নিজেই থামে। version-controlled rollback আগের অনুমোদন চুক্তি ফিরিয়ে আনে এবং আমন্ত্রণের ইতিহাস সীমাবদ্ধ আর্কাইভে সংরক্ষণ করে।

## স্থানীয় পুনর্যাচাই

সিনথেটিক ডেটায় `node --test tests/security/sprint14-*.test.mjs` চালান। native concurrency পরীক্ষার জন্য `PROBASH_TEST_PG_BIN` ও `PROBASH_TEST_PG_CLIENT`-এ disposable PostgreSQL binaries এবং স্থানীয় Node pg client দিন।

Credential-মুক্ত worktree-তে `APP_ORIGIN=http://localhost:44872`, `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:44871` ও একটি synthetic publishable key দিয়ে production build করা হয়েছে। `node tests/browser/sprint14-agency.browser.mjs` এই build-এর জন্য loopback পরিচয় ও প্রকৃত SQL ব্যবহার করে। স্থানীয় Playwright ও Chrome দরকার হলে `SPRINT14_PLAYWRIGHT` ও `SPRINT14_CHROME` নির্বাচন করে। একই build-এ Sprint 13-এর suite পর্যায়ক্রমে চালাতে যথাক্রমে `DASHBOARD_TEST_APP_PORT=44872` ও `DASHBOARD_TEST_API_PORT=44871` ব্যবহার করুন।

## স্থানীয় গ্রহণযোগ্যতার ফল · ২৪ নভেম্বর ২০২৬

| যাচাই | ফল |
| --- | --- |
| Sprint 14-এর নিজস্ব পরীক্ষা | ৩২/৩২ পাস। ডেটাবেস ১১, API ৯, UI ৯, প্রবেশপথ ৩। |
| সম্মিলিত স্বয়ংক্রিয় পরীক্ষা | একই রানে ২৭৩/২৭৩ পাস, ব্যর্থ ০, বাদ ০। Sprint 11–13, Master ও Central, পাঁচ Agency Demo এবং সংশ্লিষ্ট পূর্ববর্তী Auth, Finance ও রিপোর্ট চুক্তি অন্তর্ভুক্ত। |
| ব্রাউজার | production build-এ স্থানীয় Chromium। Agency Admin ১০/১০, একই build-এ Sprint 13 Central regression ১১/১১। ডেস্কটপ ১৩৬৬×৮৪০ ও মোবাইল ৩৯০×৮৪৪। |
| ডেটা বিচ্ছিন্নতা | ১০৬টি কৃত্রিম এজেন্সি। ১০২টিতে একই রোস্টার নাম ও স্থানীয় পজিশন ব্যবহার করে ৪,৩৮৬টি রেকর্ড। নির্বাচিত এজেন্সির ৪৩টি মিল তিন পৃষ্ঠায় ২০/২০/৩। |
| সমসাময়িক পরিবর্তন | বাস্তব disposable PostgreSQL সংযোগে একই revision-এর দুটি পরিবর্তনে একটি সফল, অন্যটি stale। Master-এর প্রত্যাহার আগে কার্যকর হলে অপেক্ষমাণ লেখা ব্যর্থ এবং কর্মীর রেকর্ড অক্ষত। |
| যাচাইকৃত উৎস | ৯টি কৃত্রিম ইন্টারভিউ/রেফারেল রেকর্ডের ৩টি বৈধ অ্যাপয়েন্টমেন্ট। রিপোর্টের অনুমতি একা থাকলে গণনা দেখা যায়। রেকর্ড অনুসন্ধানে অতিরিক্ত অনুমতি যাচাই হয়। আমন্ত্রণ গ্রহণের পর বর্তমান অ্যাডমিনের অনুমোদনের সংখ্যাটি ১, চূড়ান্ত করার পর ০। |
| কোড | TypeScript, ৪৯টি কোড ফাইলে ESLint (সতর্কতা ০), Git diff এবং স্থানীয় Next.js production build পাস। |

মূল চেকআউট `main` কমিট `f11fd7d2d8d5f8d74a5e1c6653d8aeabb3f38d40`। পূর্ববর্তী tracked tree, index এবং ১,৪৫৩টি untracked entry-এর তালিকা ও বিষয়বস্তুর যাচাই-হ্যাশ `84c072ddd419bbdf4d39985ba83b490381801de09d513f92785ba72c38d0f066` মিলেছে। Sprint 11–13 ওয়ার্কট্রি ও Batch 01 প্রার্থীর reference মিলেছে। ৫৩টি ফাইলের মধ্যে ৩৩টি নতুন এবং ২০টি সম্পাদিত। বাস্তব এজেন্সির ডেটা, অ্যাকাউন্ট, বার্তা ও আর্থিক লেনদেন পরীক্ষায় ব্যবহার করা হয়নি।

## পরিবর্তিত ফাইল

- `handoff/batch-02-sprint-14/README.md`
- `src/app/agency-admin/page.tsx`
- `src/app/agency-invitations/InvitationList.tsx`
- `src/app/agency-invitations/page.tsx`
- `src/app/api/agency-admin/context/route.ts`
- `src/app/api/agency-admin/invitations/route.ts`
- `src/app/api/agency-admin/staff/access/route.ts`
- `src/app/api/agency-admin/staff/invite/route.ts`
- `src/app/api/agency-admin/staff/member/route.ts`
- `src/app/api/agency-admin/tasks/status/route.ts`
- `src/app/api/agency-admin/workspace/route.ts`
- `src/app/api/auth/session/route.ts`
- `src/app/auth/callback/route.ts`
- `src/app/management/agencies/access-control/page.tsx`
- `src/app/robots.ts`
- `src/app/workspace/page.tsx`
- `src/components/agency-dashboard/AgencyControls.tsx`
- `src/components/agency-dashboard/AgencyDashboard.tsx`
- `src/components/agency-dashboard/AgencyWorkspace.tsx`
- `src/components/agency-dashboard/agency-dashboard.module.css`
- `src/components/agency-dashboard/presentation.ts`
- `src/components/auth/VerifiedLogin.tsx`
- `src/components/auth/WorkspaceSessionBoundary.tsx`
- `src/components/market/LegacyWidgets.tsx`
- `src/components/website-chat/WebsiteChat.tsx`
- `src/lib/access-control/registry.ts`
- `src/lib/access-control/server.ts`
- `src/lib/agency-dashboard/contract.ts`
- `src/lib/agency-dashboard/data-http.ts`
- `src/lib/agency-dashboard/data-receipts.ts`
- `src/lib/agency-dashboard/data-staff.ts`
- `src/lib/agency-dashboard/data.ts`
- `src/lib/agency-dashboard/invitations.ts`
- `src/lib/agency-dashboard/server.ts`
- `src/lib/central-dashboard/data-company-report.ts`
- `src/lib/central-dashboard/data.ts`
- `src/lib/companies/ayman-host-routing.ts`
- `src/lib/security/policy.ts`
- `src/lib/security/session-persistence.ts`
- `src/lib/security/workspace-routing.ts`
- `supabase/migrations/20261123205412_sprint14_agency_dashboard.sql`
- `supabase/rollbacks/20261123205412_sprint14_agency_dashboard.sql`
- `tests/browser/sprint13-central.browser.mjs`
- `tests/browser/sprint14-agency.browser.mjs`
- `tests/fixtures/dashboard-browser.mjs`
- `tests/fixtures/dashboard-entry.mjs`
- `tests/fixtures/sprint14-agency.mjs`
- `tests/security/auth-local.test.mjs`
- `tests/security/sprint13-central-entry.test.mjs`
- `tests/security/sprint14-agency-api.test.mjs`
- `tests/security/sprint14-agency-database.test.mjs`
- `tests/security/sprint14-agency-entry.test.mjs`
- `tests/security/sprint14-agency-ui.test.mjs`

**পরবর্তী কাজ** — এই Sprint-এর যাচাইকৃত কমিটকে ভিত্তি করে Sprint 15 · Unified Staff Dashboard-এর নিবেদিত ওয়ার্কট্রি।
