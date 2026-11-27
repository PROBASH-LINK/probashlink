# Sprint 29 · Medical Sector Management ও Executive Control

## আগের গ্রহণযোগ্যতা

Sprint 21–23-এর গৃহীত checkpoint `489f36a20adf` ইতিহাসে আছে। Sprint 24–28-এর স্থানীয় যাচাই রেকর্ডে যথাক্রমে ৯৪, ১০৮, ১৩১, ৩৭ ও ১৫৩টি পাস। Sprint 27-এর আবেদন সম্পন্ন, মেডিকেল প্রক্রিয়াধীন, ফলাফলের অপেক্ষায় ও ফলাফল প্রকাশিত UI সংরক্ষিত আছে। appointment automation, provider integration ও clinical backend পরবর্তী মালিকের নির্দেশের অপেক্ষায়। [Sprint 27](/Users/miraj/probashlink/docs/medical/sprint-27.md) · [Sprint 28](/Users/miraj/probashlink/docs/medical/sprint-28.md)

## ম্যানেজার ও Master-এর কাজ

ম্যানেজারের পাঁচটি প্রাথমিক বিভাগ **আজকের কাজ**, **অর্ডার ও পার্টনার**, **যাচাই ও অনুমোদন**, **সমস্যা ও অভিযোগ**, **হিসাব ও রিপোর্ট**। Master-এর Medical সারসংক্ষেপ বিদ্যমান Master Dashboard থেকে খোলে। রিপোর্ট একই Medical scope-এর অর্ডার, পার্টনার, জেলা, নথি, অর্থ, মার্কেটিং, অভিযোগ ও যোগাযোগের প্রমাণ থেকে তৈরি হয়। কোনো নতুন global role বা পৃথক অ্যাপ নেই।

Manager Action Center-এ পার্টনার আবেদন, বরাদ্দ ও পুনর্বিন্যাস, নথির সংশোধন, অনুমোদন এবং সংশ্লিষ্ট অডিটের জন্য আগের কর্তৃত্বপূর্ণ পৃষ্ঠাগুলোর পথ আছে। পেমেন্ট ও complaint status মূল নথি থেকে আসে। Operational oversight থেকে Finance posting বা clinical decision করা যায় না।

KPI-তে সময়পর্ব, প্রমাণ, numerator/denominator ও নির্দিষ্ট drill-down রয়েছে। প্রমাণ না থাকলে অনুপলব্ধ দেখায়। ৯০% রুটিন অটোমেশন ও ৯৫% সন্তুষ্টি পরিকল্পনার লক্ষ্য। পুরোনো S23 standalone Partner application সম্পর্কে verified organization evidence অনুপস্থিত থাকলে তাকে scoped KPI-তে ধরা হয় না।

অর্থে Sprint 26-এর gross package, verified collection, বকেয়া, actual Medical/Appointment expense, payable, settlement ও refund আলাদা। ৳২০,০০০ প্যাকেজ ও ৳৫০০ verified task fee ceiling বহাল। আদায় ও স্বীকৃত আয় পৃথক ধারণা। প্রমাণ না পাওয়া gateway charge ও recognized revenue-কে প্রকৃত মুনাফা ধরে নেওয়া হয় না। মার্কেটিং-এ Sprint 28-এর ৯০:১০ plan, draft review, verified expenditure যেখানে আছে, conversion এবং coverage recommendation ব্যবহার হয়।

## ব্যতিক্রম, backup ও অটোমেশন

- **Level 1** রুটিন উৎসের সাফল্য অথবা অনুমোদিত লোকাল retry। **Level 2** প্রাসঙ্গিক নথিসহ ম্যানেজার review। **Level 3** Master-সীমিত জরুরি বিস্তারিত ও একই Official Meta channel-এর Owner alert contract। একই ঘটনার retry নতুন ব্যতিক্রম বা alert তৈরি করে না।
- দাবিকৃত case সমাধান করতে বর্তমান একই উৎসের ইতিবাচক প্রমাণ প্রয়োজন। নিখোঁজ row বা খোলা complaint সমাধানের প্রমাণ নয়। অভিযোগে Sprint 28-এর authorized human response এবং প্রযোজ্য customer confirmation বহাল।
- একটি উদ্দেশ্যভিত্তিক লোকাল primary manager session। নিজস্ব login করা backup-এর opaque reference Master সময় ও `work` অথবা `exceptions` scope দিয়ে অনুমোদন করতে পারেন। প্রত্যাহার ও মেয়াদে কর্তৃত্ব শেষ হয়। বৈধ backup সক্রিয় থাকলে তার claim গ্রহণ করা যায় না। মেয়াদ শেষ হলে ম্যানেজারের নেওয়া পদক্ষেপ audit হয়। এসব local fixture grants।
- বিদ্যমান worker-এর প্রমাণ ও synthetic pause/failure/retry আলাদা দেখানো হয়। নোটিফিকেশনের পছন্দ, bounded periodic summary এবং duplicate suppression লোকাল contract। কোনো প্রকৃত provider job সক্রিয় হয় না।
- Deadline, reminder, threshold, capacity, budget allocation, compensation, pricing, notification cadence ও delegation সময়ের versioned proposals প্রস্তুত। কোনো operational threshold বা SLA নিজে থেকে কার্যকর করা হয়নি। স্থায়ী নীতি প্রয়োগের আগে authoritative approval প্রয়োজন। Case, claim, recovery, source, policy ও notification অডিট রাখা হয়।

## প্রিভিউ

| দৃশ্য | URL |
|---|---|
| Medical Sector Manager | [আজকের কাজ](http://localhost:3000/medical/operations) |
| Master Medical Executive | [নির্বাহী সারসংক্ষেপ](http://localhost:3000/admin/medical) |
| Manager Action Center | [যাচাই ও অনুমোদন](http://localhost:3000/medical/operations/review) |
| Exception Queue | [সমস্যা ও অভিযোগ](http://localhost:3000/medical/operations/exceptions) |
| Complaint Management | [অভিযোগ](http://localhost:3000/medical/operations/complaints) |
| Partner Performance | [পার্টনার](http://localhost:3000/medical/operations/partners) |
| Financial Overview | [অর্থ রিপোর্ট](http://localhost:3000/medical/operations/finance) |
| Marketing Overview | [মার্কেটিং](http://localhost:3000/medical/operations/marketing) |
| Automation Control Center | [অটোমেশন](http://localhost:3000/medical/operations/automation) |
| Audit Integration | [অডিট](http://localhost:3000/medical/operations/audit) |
| Master configuration and backup | [নীতি ও ব্যাকআপ](http://localhost:3000/admin/medical/configuration) |

প্রাথমিক checkout-এ `node src/lib/medical/operations-session-invite.mjs <manager|master|backup>` দিয়ে উদ্দেশ্যভিত্তিক একবারের লোকাল কোড তৈরি করা যায়। Finance এবং Marketing-এর স্বতন্ত্র grant অপরিবর্তিত।

## Architecture, RLS ও অবশিষ্ট rollout

[আর্কিটেকচার](architecture.md) · [Schema mapping](schema-proposal.md) · [ডিসপোজেবল PostgreSQL প্রস্তাব](operations-proposal.sql)। বাস্তবে Medical Manager ও Master attribution, canonical complaint/assignment proof, finance writer ও provider consent binding-এর পর্যালোচনা লাগবে। বিদ্যমান প্রোডাকশন মাইগ্রেশন, অর্থ, অনুমতি, বিজ্ঞাপন ও WhatsApp config-এ লোকাল ফল প্রয়োগ করা হয়নি।

## পরীক্ষা, সমন্বয় ও দায়িত্ব

পরীক্ষিত অ্যাপ্লিকেশন কমিট `27e4707499d729847ffc093ff7e22e31c72ca737` এবং tree `a969dbe55c78db947272b983f49798ac4fa6d4be`। একই commit-এর পৃথক archive-এ ২২১/২২১ automated regression, কোনো skip নেই। আটটি native PostgreSQL ফল এই মোটের অন্তর্ভুক্ত। TypeScript, Next.js production build ও ব্রাউজার harness-সহ ২৯টি application/test ফাইলের ESLint পাস। Production-mode-এ probe করা ১২টি পৃষ্ঠা এবং API-র GET/POST ১৪/১৪ ক্ষেত্রে ৪০৪। প্রাথমিক সার্ভারে ২০টি HTTP probe মিলেছে। এর মধ্যে ১২টি নতুন পৃষ্ঠা, অননুমোদিত API-তে ৪০১ এবং পুরোনো guest dashboard থেকে Login redirect আছে।

Chromium-এ আসল HTTP ও কৃত্রিম authorized Manager, Master ও Backup session দিয়ে ৯/৯ workflow এবং ১২টি পৃষ্ঠায় ৩২০, ৩৯০, ৭৬৮ ও ১২৮০ px-এ ৪৮/৪৮ layout check পাস। বাংলার language metadata, input label ও keyboard action যাচাই হয়েছে। প্রথম browser run-এ সাধারণ Admin session check স্থানীয় Medical Master-কে Login-এ ফেরাচ্ছিল। চূড়ান্ত commit-এ সংশোধনটি opt-in loopback-এর নির্দিষ্ট দুই পৃষ্ঠায় সীমিত। পুরোনো Recruiting Agency-র authenticated Chromium suite-এ আরও ১০/১০ পাস। Browser archive-এ ২,২০৭টি Git blob যাচাইয়ে কোনো অমিল নেই।

| Acceptance | যাচাই করা আচরণ |
|---|---|
| A–C | বিদ্যমান eligible assignment workflow এবং লোকাল routine recovery। বরাদ্দ ব্যর্থতায় একটি Level 2 case, একই ঘটনার পুনরাবৃত্তিতেও একটি case। |
| D–E | ম্যানেজারের claim ও নতুন উৎসপ্রমাণে resolution। Level 3 নিরাপত্তা ও অর্থসংক্রান্ত alert-এ শুধু Master-এর কাছে বিস্তারিত ও authenticated link। ম্যানেজারের কাছে aggregate count। |
| F–G | Sprint 28 complaint-এ মানুষের উত্তর এবং প্রযোজ্য যাচাইকৃত গ্রাহক নিশ্চিতকরণের পরেই resolution। সময় ও scope-সীমিত backup-এর মেয়াদ শেষে denial ও মূল ম্যানেজারের audited takeover। |
| H–I | Manager command দিয়ে Finance posting বা clinical decision প্রত্যাখ্যান। বিদ্যমান পৃথক approval ও clinical authority regression পাস। |
| J–K | Master-এর scoped operations, Finance ও Marketing overview। KPI-তে প্রমাণহীন value `null` এবং UI-তে অনুপলব্ধ। |
| L | বিদ্যমান Master, Marketing ও Audit regression পাস। Recruiting Agency Chromium-এ authenticated fixture-এ ১০/১০, যার মধ্যে নিজের agency-র Finance/Recruitment, cross-agency denial, mobile ও revocation আছে। |
| M | Sprint 27 customer এবং result source ও hosted SQL path-এর diff শূন্য। |

দায়িত্বে তিনটি সমান্তরাল কাজ ছিল। KPI ও read-only source projection দায়িত্বে `cohort`, authorization, exception ও backup-এ `permissions`, এবং disposable SQL/RLS ও Chromium যাচাইয়ে `control`। একীভূত UI, routes, session guard, হ্যান্ডঅফ ও সমগ্র regression প্রধান এজেন্ট যাচাই করেছে।

## পরিবর্তিত ফাইলের তালিকা

| অংশ | ফাইল |
|---|---|
| পৃষ্ঠা ও routing | `src/app/admin/{page,medical/[[...view]]/page}.tsx`, `src/app/medical/{page,partners/Portal,operations/[[...view]]/page}.tsx`, `src/app/api/medical/operations/route.ts`, `src/proxy.ts` |
| App session integration | `src/app/{layout,providers}.tsx`, `src/components/auth/WorkspaceSessionBoundary.tsx` |
| UI | `src/components/medical-operations/`-এর চারটি TSX ও একটি CSS ফাইল |
| Domain ও read models | `src/lib/medical/operations-*.ts`, `operations-session-invite.mjs`, `finance-session-store.mjs`, `marketing-store.ts` |
| যাচাই | চারটি `tests/security/medical-operations-*.test.mjs` এবং `tests/medical/operations-workspace.browser.mjs` |
| পরিকল্পনা | `docs/medical/{master-plan-v1,architecture,schema-proposal,sprint-29}.md` ও `operations-proposal.sql` |

## Sprint 21–30 গ্রহণযোগ্যতা

| Sprint | অবস্থা |
|---|---|
| 21–23 | গৃহীত foundation, Customer Portal ও Partner Registry। |
| 24–26 | Assignment, নথি, camera/gallery, payment ও settlement-এর বিদ্যমান প্রমাণ যাচাই। |
| 27 | Frontend Complete / Backend Deferred by Owner। |
| 28 | স্থানীয় Marketing, AI routing ও Official WhatsApp fixture গৃহীত। |
| 29 | LOCAL COMPLETE। কৃত্রিম ডেটায় operational, executive, authorization ও audit যাচাই সম্পন্ন। |
| 30 | Sprint 29-এর স্থানীয় baseline প্রস্তুত। মালিকের আলাদা scope-এর পরে শুরু। |
