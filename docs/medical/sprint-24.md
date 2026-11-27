# Sprint 24 · Medical Partner স্বয়ংক্রিয় বরাদ্দ

## মূল VS Code প্রিভিউ

| দৃশ্য | লিংক |
|---|---|
| Customer Order Tracking | [আমার অর্ডার](http://localhost:3000/medical/customer?view=orders) |
| Partner Assignment Dashboard | [নিজের বরাদ্দ](http://localhost:3000/medical/partners/dashboard) |
| Medical Manager Assignment Center | [দেশব্যাপী বরাদ্দ](http://localhost:3000/medical/partners/manager/assignments) |
| Manager Exception Queue | [ব্যতিক্রমের তালিকা](http://localhost:3000/medical/partners/manager/exceptions) |

প্রতিটি প্রিভিউ বিদ্যমান নমুনা সেশন ব্যবহার করে। Manager প্রবেশের একবার-ব্যবহারযোগ্য কোডের নিয়ম [Sprint 23 হ্যান্ডঅফে](sprint-23.md) আছে। পুরোনো Partner সেশন থেকে Manager অধিকার পাওয়া যায় না।

## বরাদ্দ ও অনুমতি

অর্ডার তৈরি হলে সার্ভার তার বর্তমান মালিকানা, consent, যোগাযোগ, সেবা এবং location পরীক্ষা করে। এরপর যাচাইকৃত পরিচয়, লাইসেন্স, সেবার অনুমোদন, কার্যসময়, এলাকার সক্ষমতা ও খালি reservation দেখে Partner বাছাই হয়। Pay Later-এর অর্থ অপেক্ষমাণ থাকতে পারে এবং সেবা-ভিত্তিক prepayment policy আলাদা। খোঁজের অনুমোদিত ক্রম উপজেলা, একই জেলা, প্রতিবেশী জেলা, একই বিভাগের অন্য জেলা, প্রতিবেশী বিভাগ ও দেশব্যাপী।

প্রতিটি ভৌগোলিক ধাপে স্থানীয় scoring weights ৪০ ভৌগোলিক, ২৫ capacity, ২০ performance, ১০ response এবং ৫ verified quality। অনুপস্থিত ইতিহাসে ০.৫, স্থির tie-break এবং versioned audit ব্যবহার হয়। সেবার সক্ষমতা প্রমাণ না থাকলে একমাত্র দেশব্যাপী প্রার্থীও যোগ্য হন না। সরকারি উৎসের ৬৪ জেলার সীমানা থেকে ১৫০ জেলা-জোড়া ও ১৪ বিভাগ-জোড়া নির্ধারণ হয়েছে। পদ্ধতি ও উৎস [আর্কিটেকচারে](architecture.md) আছে।

যে Partner-এর সক্রিয় offer আছে, তিনি নির্দিষ্ট সময়ের মধ্যে গ্রহণ বা কারণসহ ফিরিয়ে দিতে পারেন। গ্রাহকের প্রয়োজনীয় নমুনা যোগাযোগ শুধু নিশ্চিত ও বর্তমানে অনুমোদিত কাজে দেখা যায়। প্রত্যাখ্যান ও expiry-তে reservation ছাড়ে এবং একই Order ID পরের প্রার্থী পায়। নথি বা clinical কাজ শুরু হলে পুরোনো evidence ও reservation সংরক্ষণ করে নিরাপদ handoff-এর জন্য Manager queue-তে যায়। পূর্বের Partner-এর অপ্রয়োজনীয় contact access সঙ্গে সঙ্গে প্রত্যাহার হয়। বৈধতা বদলালে snapshot-এর action button পরের refresh পর্যন্ত দেখা যেতে পারে। সার্ভার সেই পরিবর্তন প্রত্যাখ্যান করে।

নমুনা policy-তে offer ১০ মিনিট, reminder ৫ মিনিট, নিশ্চিত হওয়ার পরে document task ২৪ ঘণ্টা, task escalation ৬০ মিনিট পরে, স্বয়ংক্রিয় offer সীমা ৫ ও cooldown ০। worker প্রতি ১৫ সেকেন্ডে চলে। প্রকৃত SLA বা fee-এর অনুমোদন এই মানগুলো থেকে আসে না। নমুনা বরাদ্দের fee ০। সংগ্রহের বিদ্যমান **সর্বোচ্চ ৫০০ টাকা** contract ও একটি task–একটি payable রেফারেন্সের পরীক্ষা বহাল। কোনো live payment বা WhatsApp adapter চালু নেই।

## A–J গ্রহণযোগ্যতা

| দৃশ্য | Chromium ও পরীক্ষার ফল |
|---|---|
| A | সাভারের অর্ডার প্রথমে সাভারের Partner পেয়েছে। |
| B | প্রথম offer ফিরিয়ে দিলে ঢাকার অন্য উপজেলার Partner, ধাপ ২। |
| C | Gazipur প্রতিবেশী জেলা, Madaripur একই বিভাগের অন্য জেলা এবং Jamalpur প্রতিবেশী বিভাগ হিসেবে যথাক্রমে ধাপ ৩, ৪ ও ৫। |
| D | explicit Dhaka coverage থাকা একমাত্র যোগ্য Panchagarh Partner, ধাপ ৬। |
| E | Partner UI থেকে কারণসহ প্রত্যাখ্যান করার পরে একই Order ID-তে পরের offer। |
| F | disposable fixture-এ offer deadline এগিয়ে দিলে Manager tick ছাড়াই server timer সেটি মেয়াদোত্তীর্ণ করে পরের offer দিয়েছে। |
| G | পূর্ণ slot-এ সমান্তরাল অর্ডার Manager queue-তে গেছে। চারটি স্বাধীন SQLite worker ও disposable PostgreSQL connection-এর পরীক্ষায় capacity ও একক active offer অক্ষত। |
| H | সব উপযুক্ত Partner অনুপলব্ধ হলে Order ID ও কারণসহ Manager Exception Queue-তে গেছে। |
| I | মেয়াদোত্তীর্ণ আগের offer confirm প্রত্যাখ্যাত, পুরোনো Partner-এর contact projection শূন্য। |
| J | নিশ্চিত হওয়ার পর ২৪ ঘণ্টার পৃথক document-task deadline শুরু। তিন নমুনা নথির পরে কাজ বন্ধ, একটি payable reference। |

Chromium স্ক্রিনশট ও লগ `/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-sprint24-local/`-এ আছে। ব্রাউজার যাত্রার জন্য একই commit-এর বিচ্ছিন্ন IPv4 checkout-এ শুধু নমুনা session ও records তৈরি হয়েছে। মূল IPv6 localhost checkout-এ পৃথক HTTP যাচাই হয়েছে।

## Sprint 21–30 গ্রহণযোগ্যতা

| Sprint | অবস্থা |
|---|---|
| 21 | স্থানীয় Medical foundation যাচাইকৃত |
| 22 | Customer Portal, মালিকানা, মূল্য ও retry প্রত্যাবর্তন যাচাইকৃত |
| 23 | Partner onboarding, registry, approval, availability ও capability যাচাইকৃত |
| 24 | স্থানীয় routing, reservation, deadline, reassignment ও exception queue যাচাইকৃত |
| 25 | পরবর্তী অনুমোদন প্রয়োজন। Private storage upload ও capture verification-এর জন্য বর্তমান assignment, stable task ID, object revision, authorized verifier এবং stale-link revocation ব্যবহার করতে হবে। |
| 26 | ভবিষ্যৎ Central Finance ও বাস্তব settlement |
| 27 | নির্দিষ্ট scope অপেক্ষমাণ |
| 28 | ভবিষ্যৎ Official WhatsApp delivery ও demand-based marketing |
| 29 | ভবিষ্যৎ sector operations, quality ও complaint escalation |
| 30 | নির্দিষ্ট scope অপেক্ষমাণ |

মূল রানটাইম স্থানীয় SQLite-এ চলে। [PostgreSQL review SQL](assignment-reservation-proposal.sql) ও [RLS প্রস্তাব](schema-proposal.md) ভবিষ্যৎ hosted integration-এর জন্য। প্রকাশের আগে বাস্তব provider service feasibility, session ও sector grants, hosted lock flow ও RLS, private storage, approved SLA/fee এবং provider delivery যাচাই প্রয়োজন। নিরাপদ handoff queue শুরু হওয়া কাজ ধরে রাখে। বাস্তব review ও document transfer ভবিষ্যৎ authorized operational workflow।

## ফাইল ও দায়িত্ব

| অংশ | ফাইল |
|---|---|
| বরাদ্দ ইঞ্জিন ও worker | `src/lib/medical/assignment-{engine,types,store,geography}.ts`, `src/instrumentation.ts`, registry capacity guard |
| অনুমতি ও API | `src/app/api/medical/{assignment,partner,customer}/route.ts`, `src/lib/medical/{assignment-access,partner-session}.ts`, `partner-session-store.mjs`, `src/proxy.ts` |
| UI | `src/app/medical/partners/`-এর Assignment Center, Exception Queue ও Partner offer view, `src/app/medical/customer/OrderActivity.tsx` এবং Medical navigation |
| পরীক্ষা | `tests/security/medical-assignment*.test.mjs`, `tests/security/medical-customer-session.test.mjs`, `tests/medical/assignment-portal.browser.mjs` |
| নথি | `docs/medical/`-এর Master Plan, architecture, schema proposal, SQL ও Sprint 24 handoff |

`cohort` ranking, eligibility, লেনদেন, worker ও test লিখেছে। `permissions` scoped API/Session এবং role denial লিখেছে। `control` Manager queue ও Partner UI লিখেছে। Primary agent boundary dataset, PostgreSQL, worker startup, Customer tracking, Chromium এবং integration যাচাই করেছে।

## একীভূত ফল

- Sprint 22 ও Sprint 23 baseline gate **৮০/৮০**, নতুন ১৪টি সহ চূড়ান্ত source **৯৪/৯৪** পরীক্ষা পাস। পৃথক native PostgreSQL 17-এ চার worker connection এক order/key-তে একই offer পেয়েছে। ভিন্ন অর্ডারের প্রতিযোগিতায় দুই slot সর্বাধিক ব্যবহার হয়েছে। Expired slot মুক্ত হয়েছে এবং দুই active offer-এর জন্য ঠিক দুটি outbox row ছিল।
- Chromium-এ A–J এবং ৩২০, ৩৭৫, ৩৯০, ৭৬৮ পিক্সেলের **১৬/১৬** layout যাচাই পাস। অপরিচিত actor ও expired partner confirmation প্রত্যাখ্যান হয়েছে। মূল localhost-এর চার প্রিভিউ HTTP 200, সেশনহীন Manager/Partner API HTTP 401, ভিন্ন origin-এর write HTTP 403।
- পর্যালোচিত application commit `88c7c38a`-এর পরিষ্কার archive থেকে Next.js production build, আলাদা TypeScript এবং changed-file ESLint পাস। Local production mode-এ প্রিভিউ ও API-তে সাতটি HTTP 404।
- মূল branch `codex/batch-03-medical-primary` ও Medical worktree `codex/batch-03-medical` সমন্বিত। ১,৪৪৭টি untracked entry ও চারটি আগেই পরিবর্তিত tracked file-এর নাম ও byte digest `da4624324692668349e7b09db7124ce0d87015935ed19643c9faf2c26c0ade0e` মিলে গেছে। GitHub main `89d9dfee`, PR #20 `3ebd5d63`। Primary server opt-in worker সহ পুনরায় চালু ও সচল। Sprint 25 শুরু হয়নি।
