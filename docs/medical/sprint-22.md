# Sprint 22 · মেডিকেল গ্রাহক পোর্টাল

মূল প্রিভিউ [গ্রাহক পোর্টাল](http://localhost:3000/medical/customer)। [Medical sector](http://localhost:3000/medical) থেকেও প্রবেশ করা যায়। এই স্থানীয় পোর্টালে নমুনা তথ্য ব্যবহার করুন।

## গ্রাহকের কাজ

১. বাংলা নির্দেশনা অনুসরণ করে নাম, মোবাইল ও এলাকা নির্বাচন করুন। ২. সেন্টারে সেবা বা বাসায় সেবার প্রাপ্যতা দেখুন। ৩. তথ্য, মোট দাম, শর্ত ও পেমেন্টের পছন্দ দেখে অর্ডার নিশ্চিত করুন। পরে নিজের অর্ডার, পেমেন্টের পছন্দ ও সহায়তার অনুরোধ দেখা যায়। ফর্মে পাসপোর্ট বা মেডিকেল ইতিহাস লাগে না।

## মূল্য ও অবস্থা

প্রস্তাবিত ২০,০০০ টাকায় আনুমানিক মেডিকেল ফি ৮,৫০০ ও অ্যাপয়েন্টমেন্ট ফি ১,৫০০ টাকা। পরিচালন ব্যয়ের আগে অবশিষ্ট ১০,০০০ টাকা। গৃহীত মূল্য ও শর্তের সংস্করণ অর্ডারে থাকে। অতিরিক্ত হোম সার্ভিসের প্রাপ্যতা ও দাম নিশ্চিত না থাকায় ওই বিকল্পে অর্ডার বা পেমেন্ট নেওয়া হয় না। পার্টনারের নথি সংগ্রহের সর্বোচ্চ ৫০০ টাকা গ্রাহকের বিলে আলাদাভাবে যোগ হয় না।

Pay Now ও Pay Later একই Order ID ও মূল্য ব্যবহার করে। পছন্দ বদলালে টাকা প্রাপ্তি রেকর্ড হয় না। স্থানীয় পরীক্ষায় যাচাইকৃত Finance evidence-এর অর্ডার, প্রতিষ্ঠান, মুদ্রা, মোট ও পুনরাবৃত্তি পরীক্ষা করা হয়। অপরিবর্তিত Sprint 21-এর নথি সংগ্রহ, অ্যাপয়েন্টমেন্ট ও clinical result-এর পৃথক অনুমতি বহাল।

## অনুমতি, কেন্দ্রীয় সংযোগ ও পুনরুদ্ধার

প্রতি ব্রাউজার সেশনে স্বতন্ত্র synthetic subject। টোকেন server-পরীক্ষিত, HttpOnly ও SameSite=Strict; মেয়াদ এক ঘণ্টা। সার্ভার প্রতিবার org ও owner পরীক্ষা করে। নমুনা গ্রাহক একই পরিচয়ে থাকা অবস্থায় draft ও order ফিরে পান। মেয়াদ শেষ হলে আগের private order দেখতে হলে ভবিষ্যতের বাস্তব verified identity recovery প্রয়োজন। এই পরিবেশে নতুন নমুনা সেশন আগের সেশনের মালিকানা পায় না।

স্থানীয় SQLite transaction-এ order, অনুরোধের পুনরাবৃত্তি ঠেকানোর key, audit এবং প্রযোজ্য notice একসঙ্গে সংরক্ষিত হয়। একই key-তে আলাদা আবেদন প্রত্যাখ্যাত হয়। বাস্তব Central Finance, hosted database, private files ও Official Meta পরিবহনের মধ্যে সংযোগ সক্রিয় করা হয়নি। [নকশা ও সংযোগের মানচিত্র](architecture.md) এবং [প্রস্তাবিত hosted schema](schema-proposal.md) দেখুন।

## Sprint 21–30 গ্রহণযোগ্যতা তালিকা

| Sprint | অবস্থা ও সীমা |
|---|---|
| 21 | স্থানীয় foundation গৃহীত; role, নথি, clinical authority, assignment ও payable চুক্তি বহাল |
| 22 | স্থানীয় পোর্টাল ও অর্ডার যাত্রা যাচাইকৃত; নিচে ফল |
| 23 | শুরু হয়নি। Owner-এর অনুমোদিত পরিধি প্রয়োজন। বাস্তব identity বা intake থাকলে যাচাইকৃত org/customer binding, RLS evidence ও privacy acceptance পূর্বশর্ত |
| 24 | ভবিষ্যৎ · উপযুক্ত সক্রিয় Partner খোঁজা ও assignment automation |
| 25 | ভবিষ্যৎ · private document collection ও বাস্তব upload যাচাই |
| 26 | ভবিষ্যৎ · Central Finance-এ payment, receipt, settlement ও Partner payable |
| 27 | শুরু হয়নি · নির্দিষ্ট পরিধি অপেক্ষমাণ |
| 28 | ভবিষ্যৎ · অনুমোদিত WhatsApp template, consent, marketing ও যোগাযোগ automation |
| 29 | ভবিষ্যৎ · sector management, অভিযোগের সময়সীমা, escalation ও নিষ্পত্তি |
| 30 | শুরু হয়নি · নির্দিষ্ট পরিধি অপেক্ষমাণ |

## সোর্স ও স্বাধীন পর্যালোচনা

শুরুর checkpoint `codex/sprint22-start-807cbab7`। GitHub main `89d9dfee` (staff Google login সংশোধনসহ) শুরুতেই এই primary ইতিহাসে অন্তর্ভুক্ত ছিল। Batch 02 PR #20 head `3ebd5d63`। আলাদা কোনোটিতেই Sprint 22 প্রকাশ করা হয়নি।

Customer UI দায়িত্বে control; disposable order store, price ও concurrent submission পরীক্ষায় cohort; session, API ও authorization পরীক্ষায় permissions। cohort আলাদাভাবে session, API ও proxy-র অনুমতির সীমা পর্যালোচনা করেছে। Primary agent notification, সীমিত স্থানীয় routing, source integration, archive build, Chromium ও HTTP acceptance যাচাই করেছে।

| ফাইল | দায়িত্ব |
|---|---|
| `src/app/medical/customer/{page.tsx,CustomerPortal.tsx,Landing.tsx,OrderForm.tsx,OrderActivity.tsx,portal-api.ts,customer.module.css}` | প্রিভিউ প্রবেশ, তিন ধাপ, tracking, সহায়তা, recovery ও responsive layout |
| `src/app/medical/page.tsx`, `src/components/market/LegacyWidgets.tsx` | Medical navigation ও স্থানীয় সহায়তার একক প্রবেশপথ |
| `src/proxy.ts`, `src/app/api/medical/customer/route.ts`, `src/lib/medical/customer-session.ts` | স্থানীয় write exception, সেশন, rate limit ও owner-bound operations |
| `src/lib/medical/{customer-order.ts,customer-order-store.ts,customer-order-directory.ts,customer-events.ts}` | মূল্য, draft, transaction, assignment eligibility, audit, support ও Official Meta notice |
| `tests/security/medical-customer-{order,session,events}.test.mjs` | ব্যবসায়িক নিয়ম, concurrency, privacy, authentication ও notification tests |
| `tests/medical/customer-portal.browser.mjs` | Chromium journey, network retry ও চারটি viewport-এর regression |
| `docs/medical/{master-plan-v1,architecture,schema-proposal,sprint-22}.md` | ব্যবসায়িক মডেল, আর্কিটেকচার, স্কিমা ও হ্যান্ডঅফ |

## স্থানীয় গ্রহণযোগ্যতার প্রমাণ

- পরীক্ষিত application revision `8b19dabe`। Primary branch `codex/batch-03-medical-primary`; সমন্বিত Medical worktree `codex/batch-03-medical`।
- ১১টি test file-এ **৬৬/৬৬ পাস**। Sprint 21-এর ৫২টি এবং নতুন event, order ও session-এর ১৪টি পরীক্ষা। চারটি আলাদা OS process-এর একই আবেদন থেকে একটি অর্ডার, একটি audit record ও একটি notice হয়েছে।
- Chromium-এ ৩২০, ৩৭৫, ৩৯০ ও ৭৬৮ CSS pixel-এ landing, personal, service, review, tracking ও support পর্যায়ে ২৪/২৪ layout check পাস। Horizontal scroll ছিল না। সক্রিয় দৃশ্যমান form control-এ accessible label পাওয়া গেছে। Keyboard দিয়ে প্রধান CTA, ব্যক্তিগত তথ্য ও পরের ধাপে যাওয়া গেছে। পূর্ণ screen-reader বা ব্যবহারকারী গবেষণা করা হয়নি।
- ফাঁকা ফর্মের বাংলা validation, নমুনা autofill দিয়ে recovery, অনুপলব্ধ home service, refresh-এর পরে draft, confirm-এর সময় পরীক্ষামূলক network failure ও একই আবেদন retry, Pay Later থেকে Pay Now, order-linked support এবং খোলা complaint status Chromium-এ যাচাই হয়েছে।
- Primary HTTP-তে Homepage, Login, Medical ও Customer Portal 200; anonymous admin 307; অবৈধ Host, ভিন্ন origin, ভুল content type, server-action header এবং পুরোনো finance route-এ স্থানীয় POST প্রত্যাখ্যাত। আলাদা দুই synthetic session-এ owner isolation, session revoke, payable status ও সহায়তার পুনরাবৃত্তি পরীক্ষা পাস।
- Primary-র ১,৪৪৭টি পূর্ববর্তী untracked entry ও ৪টি modified tracked file-এর নাম ও byte digest অক্ষত (`da4624324692668349e7b09db7124ce0d87015935ed19643c9faf2c26c0ade0e`)।
- স্ক্রিনশট ও লগের স্থানীয় অবস্থান `/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-sprint22-local/`। Chromium পরীক্ষা পুনরায় চালাতে একটি ইনস্টল করা playwright-core-এর জন্য NODE_PATH ও Chromium-এর CHROME_EXECUTABLE দিয়ে `node tests/medical/customer-portal.browser.mjs` চালান। ঐচ্ছিক MEDICAL_BROWSER_EVIDENCE directory-তে screenshot সংরক্ষণ করা যায়।
- চূড়ান্ত application source-এর পরিষ্কার archive-এ Next.js production build, পৃথক TypeScript ও changed-source ESLint পাস। স্থানীয় production-mode build-এ flag দিয়েও portal, catalog ও order POST প্রত্যেকটি HTTP 404। Sprint 22 LOCAL COMPLETE।
