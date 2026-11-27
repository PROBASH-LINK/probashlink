# Sprint 26 · Medical পেমেন্ট ও নিষ্পত্তি

## গ্রহণযোগ্যতার ভিত্তি

| Sprint | গ্রহণযোগ্যতার প্রমাণ |
|---|---|
| 21–23 | মালিকের গ্রহণ করা স্থানীয় মাইলফলক। Sprint 23 `489f36a20adf` এই শাখার ancestor। স্থানীয় regression ৮০/৮০ ও Chromium layout ২০/২০। |
| 24 | বাস্তব স্থানীয় implementation commit `88c7c38a`, গ্রহণযোগ্যতা `fa118463`। ৯৪/৯৪ regression, Chromium A–J ও ১৬টি layout। Assignment, expiry, capacity এবং একক active offer যাচাই হয়েছিল। [হ্যান্ডঅফ](sprint-24.md) |
| 25 | বাস্তব স্থানীয় application `a4e6f26c`, গ্রহণযোগ্যতা `b0411811`। ১০৮/১০৮, Chromium A–L ও ১৬টি layout। তিন নথি, সংশোধন, privacy ও একক payable যাচাই হয়েছিল। Sprint 26 বর্তমান নির্দেশ অনুযায়ী একই Guided Photo স্লটে গ্যালারি যুক্ত করেছে। [ঐতিহাসিক হ্যান্ডঅফ](sprint-25.md) |

## লোকাল ফাইন্যান্স

- একটি Order ID-তেই Pay Later ও Pay Now চলে। প্রতি নতুন অর্ডারের accepted BDT মূল্য version স্থির থাকে। `PL_MEDICAL_LOCAL_PRICE`-এ চারটি ক্ষেত্র `version`, `packageMinor`, `estimatedMedicalMinor`, `estimatedAppointmentMinor` দিয়ে আলাদা লোকাল version দেওয়া যায়। Launcher কেবল opt-in Medical mode-এ সেটি গ্রহণ করে।
- বর্তমান নমুনা প্যাকেজ ২০,০০০ টাকা, আনুমানিক Medical ব্যয় ৮,৫০০ টাকা এবং Appointment ব্যয় ১,৫০০ টাকা। আনুমানিক সেবা আয় ১০,০০০ টাকা। এই গণনার বাইরে লিপিবদ্ধ আদায়, ফেরত, বকেয়া ও actual expense দেখা যায়।
- পেমেন্ট সার্ভারের অর্থের অঙ্ক, অর্ডার, প্রতিষ্ঠান ও BDT-তে বাঁধা। লোকাল callback raw bytes, সময় ও signature যাচাই করে। পৃথক provider event এবং transaction শনাক্তকারী দিয়ে retry ও concurrency-তে একক synthetic Money Receipt থাকে। রসিদ প্রিন্টে একই reference দেখা যায়।
- বর্তমান তিন নথির স্বাধীন পর্যালোচনা শেষে বিদ্যমান assignment store একটি payable তৈরি করে। প্রতি কাজের সর্বোচ্চ ৫০,০০০ poisha। লোকাল ডিফল্ট ফি শূন্য। `PL_MEDICAL_LOCAL_DOCUMENT_FEE_MINOR` বিদ্যমান opt-in launcher-এ পরীক্ষার জন্য BDT ৫০০ পর্যন্ত poisha-তে দেওয়া যায়। নতুন নথি সংশোধনের hold pending settlement বন্ধ রাখে। ইতিমধ্যে পোস্ট করা ইতিহাস সংরক্ষিত থাকে।
- Maker অনুমোদনের জন্য ব্যয়, ফেরত, সমন্বয় বা নিষ্পত্তি প্রস্তাব করেন। Checker-এর অনুমোদনের পরও হিসাব অপরিবর্তিত থাকে। পৃথক Poster বর্তমান অনুমতি ও সর্বশেষ রসিদ/বকেয়া/প্রাপ্য পুনরায় যাচাই করে নির্দিষ্ট কাজটি পোস্ট করেন। একই প্রমাণের দ্বিতীয় পোস্ট বন্ধ।
- লোকাল নিয়মে এক অর্ডারে বাকি পুরো অঙ্কের একটি capture, এবং মূল রসিদের বিপরীতে একটি পূর্ণ বা আংশিক refund। Refund ও সমপরিমাণ cancellation credit একসঙ্গে ধরা হয়েছে। Cash ছাড়া standalone credit শুধু অবশিষ্ট বকেয়া পর্যন্ত। নতুন অর্থপ্রদান, কিস্তি, অতিরিক্ত partial refund বা ভিন্ন হিসাবনীতি আলাদা ব্যবসায়িক অনুমোদন পাবে। স্থানীয় পোস্টিংয়ে শুধু synthetic reference তৈরি হয়।
- পেমেন্ট, ফেরত, credit ও settlement-এর official Meta WhatsApp outbox চুক্তি committed source event থেকে তৈরি হয়। প্রাপক, সম্মতি এবং template অনুমোদন যাচাই করে real dispatcher চালুর কাজ আলাদা।

## অ্যাক্সেস ও প্রিভিউ

| ভূমিকা | পরিধি | লোকাল URL |
|---|---|---|
| Customer | নিজের প্রতিষ্ঠান ও নিজের অর্ডার, বকেয়া ও রসিদ। অন্য অর্ডার ও অভ্যন্তরীণ ব্যয় আড়ালে। | [অর্ডার ও রসিদ](http://localhost:3000/medical/finance/customer) |
| Partner | বর্তমান অনুমোদিত assignment-এর নির্দিষ্ট প্রাপ্য বা নিষ্পত্তি। | [পার্টনারের প্রাপ্য](http://localhost:3000/medical/finance/partner) |
| Medical Manager | অনুমোদিত মেডিকেল পরিসরের রিপোর্ট। | [ম্যানেজার](http://localhost:3000/medical/finance/manager) |
| Master | অনুমোদিত Medical Finance oversight। | [মাস্টার](http://localhost:3000/medical/finance/master) |
| Maker, Checker, Poster | আলাদা সক্রিয় স্থানীয় ভূমিকা। প্রস্তাব, সিদ্ধান্ত ও পোস্টিং আলাদা। | [অর্থ কার্যক্রম](http://localhost:3000/medical/finance/operations) |
| Guided Photo | একই স্লটে ক্যামেরা ও গ্যালারির ছবি। JPEG সরাসরি ক্যামেরায়, JPEG/PNG/WebP গ্যালারিতে। একই পোজ নির্দেশনা ও independent review। | [নির্দেশিত ছবি](http://localhost:3000/medical/partners/documents/camera) |

Customer এবং Partner তাদের বিদ্যমান স্থানীয় নমুনা parent session ব্যবহার করেন। স্থানীয় সাময়িক Finance role তৈরির কমান্ড `node src/lib/medical/finance-session-invite.mjs <maker|checker|poster|manager|master>`। প্রয়োজনীয় role-এর code নিজস্ব browser session-এ একবার ব্যবহার করুন। এই code শুধু disposable local fixture-এ কার্যকর।

## Central Finance ও ডেটাবেস

বিদ্যমান Central receipt chain `app_private.s18_post_receipt → public.s15_staff_receipt_create → public.app_receipt_accounts_create` recruiting passport, native Cash account এবং নির্দিষ্ট partial cash approval-এর ওপর নির্ভর করে। লোকাল Medical Order এই চুক্তির বাইরে। পুনর্ব্যবহৃত লোকাল receipt registry-তে মূল রসিদ তৈরি হয়। একই SQLite rollback-journal transaction-এ receipt, payment, order, audit এবং outbox update হয়। নথি এবং বিদ্যমান payable একই assignment store-এ থাকে।

[SQL প্রস্তাব](payment-settlement-proposal.sql) বাস্তব Central receipt ও posting reference-এ link রাখে। Disposable PostgreSQL test adapter দিয়ে transaction rollback, scope, RLS, receipt binding, concurrent replay ও distinct signer পরীক্ষা হয়েছে। Hosted সংযোগের আগে Medical order-উপযোগী native Central writer, Auth subject/organization/purpose mapping, অনুমোদিত provider ও callback, এবং পৃথক migration ও payment authorization প্রয়োজন। এমন adapter ছাড়া বাস্তব অর্থ লিপিবদ্ধ করা যাবে না।

## যাচাইয়ের ফল

Application revision `9a5262343b190b5bc66c157ff5dd173f6cf45b87`।

- সমন্বিত `node --test` **১৩১/১৩১**, fail ০, skipped ০। আগের Sprint 21–25 ও প্রয়োজনীয় Batch access regression, নতুন SQLite ৮টি Finance test, Finance HTTP ৪টি এবং PostgreSQL Finance suite-সহ ৮টি ফল অন্তর্ভুক্ত।
- পেমেন্টের raw signature, সময়, payload, owner, sector ও BDT amount বদলালে অনুরোধ প্রত্যাখ্যাত হয়েছে। Concurrent retry-তে একটি capture, receipt, posting ও notice। Notice লেখায় কৃত্রিম ত্রুটি দিলে receipt, audit এবং order state একসঙ্গে rollback হয়েছে।
- আলাদা local role, PostgreSQL RLS, নিজস্ব customer, assigned partner, অন্য organization/sector, inactive signer, credit সীমা, document correction hold এবং refund-এর মূল receipt সংরক্ষণ যাচাই হয়েছে।
- Next.js production build, পৃথক TypeScript ও ৪৭টি পরিবর্তিত JS/TS/TSX ফাইলের ESLint পাস। Production mode-এ opt-in flag জোর করে দিলেও পাঁচটি Finance পৃষ্ঠা, Finance GET/POST ও Guided Photo মিলিয়ে ৯/৯টি অনুরোধ ৪০৪।
- Chromium-এ **৮টি গ্রহণযোগ্যতার দৃশ্য ও ৩৬টি layout** পাস। ৩২০/৩৯০/৭৬৮/১২৮০ px-এ ৯টি UI state পরীক্ষা হয়েছে। আসল লোকাল API ও সম্পূর্ণ synthetic records দিয়ে একই অর্ডারের রসিদ ও print layout, simulated direct camera এবং gallery replacement, BDT ৪২৫ payable, খরচ, settlement, refund, credit, পৃথক signer, অনুমোদন ও প্রত্যাখ্যান যাচাই হয়েছে। পরীক্ষার কপির ৩,২৮৭টি tracked path-এর content ও mode মূল application revision-এর সঙ্গে মিলেছে।
- Primary IPv6 loopback-এ Homepage, Login, Guided Photo ও পাঁচ Finance পৃষ্ঠা HTTP ২০০। সেশনহীন Finance API ৪০১। Cross-origin, Server Action spoof এবং পুরোনো business payment mutation ৪০৩। এই HTTP ফল authenticated production Master acceptance বোঝায় না।


যাচাইয়ের লগ, exact source parity, পরিবর্তিত ফাইলের পূর্ণ তালিকা ও স্ক্রিনশট shared workspace-এর `output/medical-sprint26-local/`-এ আছে।

## পরিবর্তিত ফাইল

- Finance screen ও API `src/app/medical/finance/`, `src/app/api/medical/finance/route.ts` এবং বিদ্যমান Customer/Partner entry points।
- মূল্য, payment evidence, Central reference, settlement, audit এবং local role `src/lib/medical/{customer-pricing,finance-*}`, customer order store, assignment store ও launcher।
- Guided Photo `src/app/medical/partners/documents/`, documents route, document store, validator ও task rules। আগের illustration ব্যবহার করা হয়েছে।
- ডেটাবেস ও পরীক্ষা `docs/medical/{payment-settlement-proposal,document-revision-proposal}.sql`, `tests/security/medical-*.test.mjs`, `tests/medical/finance-portal.browser.mjs`।
- পরিকল্পনা ও চেকলিস্ট `docs/medical/{master-plan-v1,architecture,schema-proposal,sprint-21,sprint-25,sprint-26}.md`।

## Sprint 21–30 চেকলিস্ট

| Sprint | বর্তমান অবস্থা |
|---|---|
| 21 | স্থানীয় foundation গৃহীত। |
| 22 | স্থানীয় Customer Portal ও versioned order গৃহীত। |
| 23 | স্থানীয় diagnostic partner registry ও scope গৃহীত। |
| 24 | স্থানীয় assignment, capacity ও escalation যাচাইকৃত। |
| 25 | স্থানীয় private document ও বর্তমান তিন নথির verification যাচাইকৃত। Camera এবং gallery একই স্লটে গৃহীত। |
| 26 | স্থানীয় payment ও settlement যাচাই সম্পন্ন। Production integration পূর্বশর্ত ওপরের বিভাগে আছে। |
| 27 | বর্তমান handoff থেকে লোকাল কাজের জন্য প্রস্তুত। আলাদা নির্দেশের অপেক্ষায়। |
| 28 | Official WhatsApp ও marketing-এর আলাদা অনুমোদিত scope-এর অপেক্ষায়। |
| 29 | Sector operations, quality ও complaint escalation-এর আলাদা নির্দেশের অপেক্ষায়। |
| 30 | পরিধি ও acceptance আলাদাভাবে নির্ধারণ হবে। |
