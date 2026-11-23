# Sprint 16 · Marketing Dashboard

নিবেদিত শাখা `codex/batch-02-sprint-16-marketing-dashboard`। ভিত্তি Sprint 15-এর `fc1eda8dde3e7ef4ac1cbfd55acf0a23bd799eb3`। ড্যাশবোর্ডের ঠিকানা `/marketing-dashboard`।

## প্রবেশ ও অনুমতি

Marketing Staff-কে নির্দিষ্ট এজেন্সিতে সক্রিয় grant এবং `marketing.dashboard.view` দিতে হয়। একাধিক যোগ্য এজেন্সি থাকলে নির্বাচক থেকে একটি বেছে নিতে হয়। Staff বা senior dashboard-এর প্রবেশাধিকার এবং Marketing Dashboard-এর প্রবেশাধিকার আলাদাভাবে যাচাই হয়। সাইন-ইন, অ্যাপে ফিরে আসা, সরাসরি URL ও প্রতিটি API-তে একই পরিচয় যাচাই হয়।

| পর্দা | প্রয়োজনীয় অতিরিক্ত অনুমতি | তথ্যের উৎস ও কাজ |
| --- | --- | --- |
| সারসংক্ষেপ | প্রতিটি সূচকের নিজস্ব অনুমতি | দেখা যায় এমন CRM লিড, ইনকোয়ারি, কাজ, নির্ধারিত ফলো-আপ, চ্যানেল ও ক্যাম্পেইনের হিসাব। অনুপস্থিত উৎসের মান অজানা দেখায়। |
| লিড | `lead.view`, পরিবর্তনে `lead.edit` | AL ISLAH CRM-এ এজেন্সি, native staff ও নির্দিষ্ট রেকর্ডের assignment মেলাতে হয়। রেকর্ড নম্বর, অবস্থা, উৎস, নিজের দায়িত্ব ও ফলো-আপ দেখা যায়। যাচাইকৃত native RLS ও edit অনুমতি থাকলে অবস্থা এবং ফলো-আপের তারিখ বদলানো যায়। |
| Meta Lead Ads | `lead.view` | মূল ফর্ম জমার রেকর্ডের সঙ্গে অর্পিত marketplace কথোপকথন মেলে। CRM লিডের থেকে আলাদা তালিকা ও হিসাব। জমা ফর্মের উত্তর ও যোগাযোগের পরিচয় প্রকাশ করা হয় না। |
| ইনকোয়ারি | `inquiry.view`, পরিবর্তনে `inquiry.edit` | নিজের বর্তমান marketplace ইনকোয়ারির উৎস, অবস্থা, দায়িত্ব, ইতিহাস ও অনুমোদিত অভ্যন্তরীণ নোট। |
| ক্যাম্পেইন | `campaign.view`; রাউটিং থেকে অর্পিত ইনকোয়ারির সংখ্যা দেখতে `campaign.report.view` ও `inquiry.view` | বিদ্যমান ক্যাম্পেইন-এজেন্সি রাউটিংয়ের সক্রিয়তা ও সংশ্লিষ্ট নিজের ইনকোয়ারি। বিজ্ঞাপনের প্রকাশ, বাজেট, ব্যয় ও ROI-এর যাচাইকৃত উৎস এখানে নেই। |
| Official Meta inbox | `whatsapp.view`, `messenger.view` অথবা `facebook.comment.view`, প্রতি চ্যানেলে আলাদা | নির্দিষ্ট অফিসিয়াল অ্যাকাউন্ট, থ্রেড বা অপারেটরের যুক্ত করা কমেন্ট এবং রেকর্ডের বর্তমান দায়িত্ব মিলিয়ে সীমিত মেটাডেটা। স্থানীয়ভাবে দেখা ডেলিভারি অবস্থা, থ্রেডভিত্তিক যোগাযোগ বন্ধের অনুরোধ ও কর্মী দায়িত্ব নিয়েছেন কি না দেখা যায়। |
| কাজ ও ফলো-আপ | `staff.task.view`, পরিবর্তনে `staff.task.edit` | মূল কাজের অবস্থা, নিজের নির্ধারিত ফলো-আপ, আজকের ও মেয়াদোত্তীর্ণ তালিকা। আজ ও মেয়াদোত্তীর্ণ গণনা ঢাকার সময় অনুযায়ী অর্পিত marketplace কাজের জন্য। CRM ফলো-আপ তারিখ আলাদা। পরিবর্তনের আগে বর্তমান revision ও ব্যবহারকারীর নিশ্চিতকরণ লাগে। |
| রিপোর্ট ও কার্যক্রম | `marketing.report.view` ও তথ্যের নিজস্ব অনুমতি; ব্যক্তিগত কার্যক্রমে `audit.view` | দেখা যায় এমন লিডের উৎস, অবস্থা, রেকর্ডকৃত conversion ও সংশ্লিষ্ট উৎস থাকলে প্রথম উত্তরের সময়। নিজের নথিভুক্ত কার্যক্রম বর্তমান দায়িত্বের মধ্যে সীমিত। |

## SQL ও API নির্ভরতা

১. Sprint 11–15-এর পরে `supabase/migrations/20261123213500_sprint16_marketing_dashboard.sql`। এটি মূল মার্কেটিং ফাংশন, পরিবর্তনের অনুমতি, CRM পরিবর্তনের audit এবং রেকর্ডের version যাচাই সরবরাহ করে।

২. এর পরে `supabase/migrations/20261123215502_sprint16_marketing_channels.sql`। এটি campaign routing ও Official Meta-এর বিদ্যমান তথ্যের read-only adapter। বিপরীত পরিবর্তন দুটি `supabase/rollbacks/`-এ একই নামে আছে। ভবিষ্যতে অনুমোদিত rollback-এ প্রথমে channel adapter, পরে মূল migration-এর rollback পর্যালোচনা করুন। কার্যকর নতুন grant থাকলে মূল rollback থামে। অনুমোদিত rollback আগের audit journal ব্যক্তিগত archive-এ রাখে। পুনঃপ্রয়োগে মূল table, sequence, index ও সুরক্ষা trigger-সহ একই journal ফিরে আসে।

ড্যাশবোর্ডে চারটি caller-bound HTTP route আছে। `GET /api/marketing-dashboard/context` অনুমোদিত এজেন্সি ও permission ফেরত দেয়। `GET /workspace` তালিকা ও সূচক এবং `GET /detail` নির্দিষ্ট অর্পিত রেকর্ড ফেরত দেয়। একই prefix-এর `POST /update` অনুমোদিত ক্ষেত্রের নিশ্চিত করা পরিবর্তন গ্রহণ করে। যোগাযোগ পাঠানো বা বিজ্ঞাপন চালুর endpoint যোগ করা হয়নি।

## প্রযোজ্য ব্যবসায়িক সীমা

- বিদ্যমান সরাসরি CRM পুনর্বণ্টনের writer-এ Master Owner লাগে। Marketplace transfer-এ নিজস্ব সম্মতি ও অনুমোদনের ক্রম আছে। `lead.assign` অথবা `inquiry.assign` একাই ওই কার্যক্রমের অনুমতি দেয় না। নতুন লিড নিবন্ধন, bulk export, cross-team reassignment বা campaign spending এই ড্যাশবোর্ডের কাজ নয়।
- অন্য এজেন্সির native CRM-এ অধিকার নিশ্চিত করতে সেই প্রতিষ্ঠানের নিজস্ব পরিচয়, রেকর্ডের দায়িত্ব ও writer-এর প্রমাণ লাগে। যাচাইকৃত marketplace কাজ ও Lead Ads জমা নিজের এজেন্সিগত দায়িত্বের মধ্যে ব্যবহার করা যায়।
- একই ব্যক্তির আলাদা ইনকোয়ারিতে সংলাপের তথ্য মেশানো হয় না। অনুমোদিত sender ও template, opt-out, consent, idempotency এবং provider acknowledgement-এর নিজস্ব যোগাযোগব্যবস্থা বহাল। এই ড্যাশবোর্ডে মেসেজ পাঠানোর ব্যবস্থা নেই। নিজের আগের reply request অডিটে এবং provider-এর স্বীকৃত ডেলিভারি অবস্থা ইনবক্সে দেখা যায়।
- প্রোডাকশন প্রকাশ, SQL বা লাইভ Meta যাচাইয়ের জন্য পৃথক অনুমোদন প্রয়োজন। পরবর্তী পরিকল্পিত কাজ Sprint 17 — Agency Activity & Audit Center।

## স্থানীয় গ্রহণযোগ্যতা

- সম্পূর্ণ TypeScript, ৩৬টি পরিবর্তিত কোড ও টেস্ট ফাইলে ESLint, Git diff এবং Next.js 16.4.6-এর স্থানীয় production build পাস। ৫৮টি নির্বাচিত ফাইলে ৩৮৯/৩৮৯ স্বয়ংক্রিয় পরীক্ষা পাস, বাদ পড়েছে ০।
- চূড়ান্ত বিল্ডে Marketing ১১/১১, Unified Staff ১২/১২, Agency Admin ১০/১০ এবং Central Admin ১১/১১ ব্রাউজার চেক পাস। পাঁচটি এজেন্সির ডেমোও খুলে দেখা হয়েছে। ডেস্কটপ ১৩৬৬×৮৪০ এবং মোবাইল ৩৯০×৮৪৪-এ synthetic session ব্যবহার করা হয়েছে।
- ১০৬টি synthetic এজেন্সির পরীক্ষায় ১,১১১টি অন্য এজেন্সির একই রকম দেখতে লিডের মধ্যে নিজের ৪৩টি লিড ২০/২০/৩ করে এসেছে। ভিন্ন রেকর্ড, অর্পণ বদল, এজেন্সি বদল, মেয়াদ শেষ ও অনুমতি প্রত্যাহার পরীক্ষা হয়েছে।
- দুটি স্বাধীন PostgreSQL সংযোগে একই revision-এর প্রতিদ্বন্দ্বী পরিবর্তনের একটি সফল হয়েছে। একই অনুরোধ পুনরায় পাঠানোয় দ্বিতীয় audit event তৈরি হয়নি। অনুমতি প্রত্যাহারের জন্য অপেক্ষমাণ পরিবর্তন প্রত্যাখ্যাত হয়েছে। মূল audit ও অনুমতির পরীক্ষা সরাসরি SQL এবং HTTP দুই স্তরেই হয়েছে।
- একই গ্রাহক শনাক্তকারীযুক্ত দুটি পৃথক Meta থ্রেড পরীক্ষা হয়েছে। একটি থ্রেডের STOP অন্যটির কর্মীর কাছে প্রকাশ পায়নি। চারটি স্থানীয় inbox এন্ট্রি ও একটি রাউটিং ক্যাম্পেইন দিয়ে অফিশিয়াল অ্যাকাউন্ট, বরাদ্দ, ডেলিভারির অবস্থা ও মানব হস্তান্তর যাচাই হয়েছে। কোনো provider API, বাস্তব গ্রাহক বা আসল বিজ্ঞাপন ব্যবহার করা হয়নি।
- মূল checkout-এর `main` কমিট `f11fd7d2d8d5f8d74a5e1c6653d8aeabb3f38d40`। tracked tree ও index `36a44eba5db41c3b7253687253b61c980a0ec5ba`। ১,৪৫৩টি untracked entry-র সম্মিলিত fingerprint `84c072ddd419bbdf4d39985ba83b490381801de09d513f92785ba72c38d0f066`। Sprint 11–15-এর শাখা, তাদের worktree এবং Batch 01-এর অবস্থাও মিলেছে।

## পরিবর্তিত ফাইল

২৭টি নতুন ও ১৫টি সংশোধিত ফাইল।

- `handoff/batch-02-sprint-16/README.md`
- `src/app/api/auth/session/route.ts`
- `src/app/api/marketing-dashboard/context/route.ts`
- `src/app/api/marketing-dashboard/detail/route.ts`
- `src/app/api/marketing-dashboard/update/route.ts`
- `src/app/api/marketing-dashboard/workspace/route.ts`
- `src/app/auth/callback/route.ts`
- `src/app/management/agencies/access-control/page.tsx`
- `src/app/marketing-dashboard/page.tsx`
- `src/app/robots.ts`
- `src/components/auth/WorkspaceSessionBoundary.tsx`
- `src/components/market/LegacyWidgets.tsx`
- `src/components/marketing-dashboard/MarketingDashboard.tsx`
- `src/components/marketing-dashboard/MarketingRecord.tsx`
- `src/components/marketing-dashboard/MarketingWorkspace.tsx`
- `src/components/marketing-dashboard/marketing-dashboard.module.css`
- `src/components/marketing-dashboard/presentation.ts`
- `src/components/website-chat/WebsiteChat.tsx`
- `src/lib/access-control/registry.ts`
- `src/lib/access-control/server.ts`
- `src/lib/companies/ayman-host-routing.ts`
- `src/lib/marketing-dashboard/contract.ts`
- `src/lib/marketing-dashboard/data-http.ts`
- `src/lib/marketing-dashboard/data-writes.ts`
- `src/lib/marketing-dashboard/data.ts`
- `src/lib/marketing-dashboard/server.ts`
- `src/lib/security/policy.ts`
- `src/lib/security/session-persistence.ts`
- `src/lib/security/workspace-routing.ts`
- `supabase/migrations/20261123213500_sprint16_marketing_dashboard.sql`
- `supabase/migrations/20261123215502_sprint16_marketing_channels.sql`
- `supabase/rollbacks/20261123213500_sprint16_marketing_dashboard.sql`
- `supabase/rollbacks/20261123215502_sprint16_marketing_channels.sql`
- `tests/browser/sprint16-marketing.browser.mjs`
- `tests/fixtures/dashboard-entry.mjs`
- `tests/fixtures/sprint16-marketing-channels.mjs`
- `tests/fixtures/sprint16-marketing.mjs`
- `tests/security/auth-local.test.mjs`
- `tests/security/sprint16-marketing-api.test.mjs`
- `tests/security/sprint16-marketing-database.test.mjs`
- `tests/security/sprint16-marketing-entry.test.mjs`
- `tests/security/sprint16-marketing-ui.test.mjs`
