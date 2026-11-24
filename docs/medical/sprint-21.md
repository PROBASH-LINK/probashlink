# Sprint 21 · Medical foundation-এর স্থানীয় হ্যান্ডঅফ

মূল VS Code checkout-এর branch `codex/batch-03-medical-primary` এবং Medical worktree-এর branch `codex/batch-03-medical` একই যাচাইকৃত source বহন করে। আগের consolidated baseline `313b01a9` ও Medical checkpoint `8a9bb456` থেকে ইতিহাস সংরক্ষিত। কার্যকরী source commit `5fc80b85`। পরবর্তী হ্যান্ডঅফ commit-এ রিপোর্ট ও নকশার ব্যাখ্যা আছে।

[মূল প্রিভিউ](http://localhost:3000/medical) · [Master Plan](master-plan-v1.md) · [ডায়াগ্রাম ও কেন্দ্রীয় সংযোগ মানচিত্র](architecture.md) · [প্রস্তাবিত schema, RLS ও permission matrix](schema-proposal.md)

## Sprint 21-এ কী ব্যবহার করা যায়

একই ওয়েবসাইটে Manager, Master, Partner ও Customer-এর চারটি synthetic view আছে। যাচাইকৃত nationwide Medical grant একাধিক organization-এর medical order দেখতে দেয়। গ্রাহকের ক্ষেত্রে পরিচয় ও order ownership এবং Partner-এর ক্ষেত্রে অনুমোদন ও সক্রিয় assignment মিলতে হয়। ক্লিনিক্যাল ফল যাচাই ও প্রকাশে প্রতিষ্ঠান, নির্দিষ্ট case, purpose ও বর্তমান revision পরীক্ষা হয়।

Partner অর্ডার নিশ্চিত করার পরে Passport Scan Copy, Passport-size Photo এবং Guided Camera-captured Photo-এর নমুনা জমা দিতে পারেন। তিনটি বর্তমান সংস্করণ যাচাই হলে শুধু document collection সম্পন্ন হয়। প্রতি যোগ্য task-এ একবার সর্বোচ্চ ৫০০ টাকা payable প্রস্তাব করা যায়। বাস্তব ফাইল, অর্থ লেনদেন, clinical result, WhatsApp dispatch ও hosted database সংযোগ ভবিষ্যৎ কাজ।

## যাচাইয়ের প্রমাণ

- Source-এর আটটি test file-এ ৫২/৫২ পাস। Medical rules, access routes, disposable PostgreSQL-এ role/concurrency, local auth/relay ও বিদ্যমান Medical list/lease অন্তর্ভুক্ত। নতুন দুই Medical suite-এ ১৫টি পরীক্ষা।
- Chrome-এর বিদ্যমান সেশনে স্থানীয় Homepage, Login এবং protected Master Executive overview দেখা গেছে। Session ছাড়া `/admin`-এ HTTP 307 দিয়ে Login-এ পাঠানো হয়েছে। Local read-only relay-তে কয়েকটি agency overview request 503 দিয়েছে। ঐ রিপোর্টগুলির তথ্য যাচাই অসম্পূর্ণ।
- Chrome-এ Manager তিনটি demo order ও assigned Partner একটি order পেয়েছে। Partner-এর তিনটি নমুনায় ১/৩ ও ২/৩-এ pending, ৩/৩-এ স্বয়ংক্রিয় completion। Customer-এর অন্য scope ও clinical grants-এর ইতিবাচক/নেতিবাচক ফল automated fixtures দিয়ে যাচাই হয়েছে।
- HTTP-তে Homepage, Login ও Medical 200, Customer-এর verification view 404, অপরিচিত Host 403। আগের 431-এর জন্য শুধু opt-in read-only স্থানীয় launcher-এ header সীমা 64 KiB। একই Chrome সেশনে পৃষ্ঠা খুলেছে। নির্দিষ্ট cookie-কে কারণ হিসেবে শনাক্ত করা হয়নি।
- Primary-র ১,৪৪৭টি untracked entry ও ৪টি আগে থেকেই পরিবর্তিত tracked file-এর নাম ও বিষয়বস্তুর সম্মিলিত SHA-256 আগে ও পরে একই: `da4624324692668349e7b09db7124ce0d87015935ed19643c9faf2c26c0ade0e`।
- পুনরায় local preview চালাতে primary-তে `PL_MEDICAL_LOCAL_PREVIEW=1 npm run dev` ব্যবহার করুন। বিল্ট অ্যাপে preview বন্ধ থাকে। Worktree-এর isolated launcher-এর ঠিকানা `http://127.0.0.1:3021/medical`।

## পরিবর্তিত ফাইল

| অংশ | ফাইল |
|---|---|
| পৃষ্ঠা ও navigation | `src/app/admin/page.tsx`, `src/app/medical/{page.tsx,PartnerTask.tsx,document-labels.ts,medical.module.css}` |
| সার্ভার অনুমতি ও integration | `src/lib/medical/{foundation.ts,task.ts,integrations.ts}` |
| স্থানীয় launcher | `scripts/development/{config.mjs,medical-preview.sh}` |
| পরীক্ষা | `tests/security/{medical-foundation,medical-document-task}.test.mjs` |
| পরিকল্পনা ও প্রমাণ | `docs/medical/{master-plan-v1,architecture,schema-proposal,sprint-21}.md` |

## Sprint 21–30 চেকলিস্ট

পরবর্তী Sprint-গুলোর বর্তমান গ্রহণযোগ্যতা [Sprint 26 চেকলিস্টে](sprint-26.md#sprint-2130-চেকলিস্ট) আছে। নিচে Sprint 21-এর হ্যান্ডঅফের অবস্থা সংরক্ষিত আছে।

| Sprint | অবস্থা | অনুমোদিত সীমা বা পরবর্তী শর্ত |
|---|---|---|
| 21 | স্থানীয় foundation | উপরের যাচাই ও নিচের build ফল |
| 22 | শুরু হয়নি | Owner-এর নির্ধারিত scope নিয়ে শুরু করা যাবে। বাস্তব onboarding হলে verified identity binding ও private storage acceptance আগে লাগবে। |
| 23 | শুরু হয়নি | আলাদা কাজের পরিধি নির্ধারণ বাকি |
| 24 | শুরু হয়নি | ছয় স্তরের geographic assignment, feasible coverage, deadline, reminder ও escalation বাস্তবায়ন |
| 25 | শুরু হয়নি | আলাদা কাজের পরিধি নির্ধারণ বাকি |
| 26 | শুরু হয়নি | Central Finance payable, transactional idempotency, audit/outbox এবং payment-status delivery |
| 27 | শুরু হয়নি | আলাদা কাজের পরিধি নির্ধারণ বাকি |
| 28 | শুরু হয়নি | আলাদা কাজের পরিধি নির্ধারণ বাকি |
| 29 | শুরু হয়নি | আলাদা কাজের পরিধি নির্ধারণ বাকি |
| 30 | শুরু হয়নি | আলাদা কাজের পরিধি নির্ধারণ বাকি |

বাস্তব ব্যবহারের আগে disposable database-এ প্রস্তাবিত Medical RLS ও concurrent payable transaction, private object access, clinical provider authority এবং Official WhatsApp adapter যাচাই করতে হবে। Marketing, support ও complaint lifecycle-এর সম্মত চাহিদা Master Plan-এ আছে।

## Build ও গ্রহণযোগ্যতা

যাচাইকৃত application commit-এর পরিষ্কার Git archive-এ Next.js production build ও পৃথক TypeScript check পাস। পরিবর্তিত JS/TS/TSX-এ ESLint পাস। একই build স্থানীয় production mode-এ চালিয়ে opt-in flag এবং অনুমোদিত Host সহ Medical route-এ HTTP 404 পাওয়া গেছে। Sprint 21-এর স্থানীয় foundation সম্পন্ন। Sprint 22 শুরু করতে Owner-এর পরবর্তী নির্দেশনা প্রয়োজন।
