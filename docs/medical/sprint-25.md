# Sprint 25 · মেডিকেল নথি সংগ্রহ ও যাচাই

> Sprint 26-এ একই Guided Photo স্লটে গ্যালারির ছবিও গ্রহণ করা হয়েছে। নিচের পরীক্ষাগুলো Sprint 25-এর গ্রহণযোগ্যতার রেকর্ড। [বর্তমান নির্দেশনা](sprint-26.md)

## মূল VS Code প্রিভিউ

| পৃষ্ঠা | ঠিকানা |
|---|---|
| Partner Document Collection | [তিন নথির তালিকা](http://localhost:3000/medical/partners/documents) |
| Guided Camera Capture | [নির্দেশিত ক্যামেরা](http://localhost:3000/medical/partners/documents/camera) |
| Customer Document Progress | [নিজের অর্ডারে নথির অবস্থা](http://localhost:3000/medical/customer?view=orders) |
| Manager Verification Center | [নথি যাচাই কেন্দ্র](http://localhost:3000/medical/partners/manager/documents) |
| Document Exception Queue | [নথির ব্যতিক্রম](http://localhost:3000/medical/partners/manager/documents/exceptions) |

Partner-কে নিজের বরাদ্দ নিশ্চিত করতে হবে। Manager-এর সক্রিয় সেশনের পাশাপাশি স্থানীয় টার্মিনালে `node src/lib/medical/partner-session-invite.mjs --document-review` চালিয়ে পাওয়া একবারের reviewer code দিয়ে নথি scope খুলতে হয়। ইতিহাসে পরীক্ষিত পুরোনো local task-এর স্ট্যাটাস থাকে। বর্তমান নথি সংগ্রহের জন্য Smart Assignment-এর নিশ্চিত কাজ ব্যবহার করুন।

## নথি, ক্যামেরা ও যাচাই

- আবশ্যিক স্লট **Passport Scan Copy**, **Passport-size Photo** ও **Guided Camera-captured Photo**। প্রথমটি JPG, PNG, WebP বা PDF এবং দ্বিতীয়টি JPG, PNG, WebP গ্রহণ করে। তৃতীয়টির জন্য order- ও revision-bound ক্যামেরা সেশন ও তার JPEG লাগে। সাধারণ gallery upload দিয়ে ওই স্লট পূরণ হয় না।
- মূল চিত্রের মুখ, দুই হাতের তালু, পুরো ফ্রেম ও আলো অনুসরণ করে নতুন কাল্পনিক illustration ও মোবাইল নির্দেশনা ব্যবহার করা হয়েছে। ক্যামেরা বন্ধ বা অনুমতি প্রত্যাখ্যাত হলে আবার চেষ্টা বা সহায়তার রাস্তায় যায়। Browser camera metadata liveness, ব্যক্তির পরিচয় বা পাসপোর্টের সত্যতা প্রমাণ করে না।
- সার্ভার সর্বোচ্চ ৬ MiB, নামের extension, ফাইল signature ও ধরন মেলায় এবং bounded image/PDF decoding চালায়। আলো, ছোট মাপ, অস্পষ্টতা ও নির্ধারিত পাতার সন্দেহ reviewer-কে জানায়। সন্দেহজনক PDF আলাদা থাকে। প্রিভিউতে অনুমোদিত production malware scanner বা OCR নেই।
- নথি private SQLite-এ আলাদা revision হিসেবে থাকে। স্বল্পমেয়াদি একবারের object handle redeem করার সময় সক্রিয় সেশন, purpose, current revision ও assignment আবার পরীক্ষা হয়। অতীতের revision ও audit সংরক্ষিত। ছবি privately দেখা যায়। PDF-এর জন্য উদ্দেশ্য-সীমিত download, embedded browser PDF execution নেই।
- পৃথক reviewer একই বর্তমান revision দেখার পরে সিদ্ধান্ত দেন। একটি নথি প্রত্যাখ্যাত হলে শুধু সেই নথির নতুন revision লাগে। তিনটি current verified নথি পেলে collection task স্বয়ংক্রিয়ভাবে শেষ হয় এবং একটিমাত্র local payable reference তৈরি হয়। সর্বোচ্চ ৫০০ টাকা contract আলাদা। পূর্বে completed task সংশোধন করলে আগের payable ধরে adjustment review হয়। কোনো settlement adapter যুক্ত হয়নি।
- Store-এ স্থানীয় Official Meta event reference আছে। এতে order, assignment, task ও প্রযোজ্য revision চিহ্নিত। বার্তার payload-এ নথি বা private access handle থাকে না।

[আর্কিটেকচার ডায়াগ্রাম](architecture.md) · [ডেটাবেস ও RLS নকশা](schema-proposal.md) · [Review SQL](document-revision-proposal.sql)

## Sprint 21–30 গ্রহণযোগ্যতা

| Sprint | অবস্থা |
|---|---|
| 21 | স্থানীয় Medical foundation যাচাইকৃত |
| 22 | স্থানীয় Customer Portal ও order lifecycle যাচাইকৃত |
| 23 | স্থানীয় Partner রেজিস্ট্রি, সক্ষমতা ও অনুমোদন যাচাইকৃত |
| 24 | স্থানীয় assignment, deadline, reassignment ও exception queue যাচাইকৃত |
| 25 | নথি workflow-এর পরীক্ষার ফল নিচে |
| 26 | পরবর্তী অনুমোদিত Sprint। Central Finance-এ stable task key, agreed fee, unique payable, adjustment hold, verified receipt ও settlement evidence যুক্ত করা বাকি। |
| 27 | পরিধি নির্ধারণ অপেক্ষমাণ |
| 28 | Official WhatsApp delivery ও demand-based marketing |
| 29 | Sector operations, quality এবং complaint escalation |
| 30 | পরিধি নির্ধারণ অপেক্ষমাণ |

## দায়িত্ব

`cohort` current revision, capture/read ticket, reconciliation ও concurrent completion পরীক্ষা লিখেছে। `permissions` scoped API, reviewer grant, rate limit ও পুরোনো verification shortcut বন্ধ করেছে। `control` বাংলা Partner upload, guided camera ও Manager review UI তৈরি করেছে। Primary agent validation, reference illustration, Customer progress, disposable PostgreSQL, সম্মিলিত Chromium এবং integration পরীক্ষা করেছে।

## A–L গ্রহণযোগ্যতার প্রমাণ

| দৃশ্য | স্থানীয় ফল |
|---|---|
| A | নিশ্চিত Partner নিজের order ও তিনটি স্লট খুলতে পেরেছেন। |
| B–C | নমুনা পাসপোর্ট ও ছবি আপলোড হয়েছে। Chromium-এ পাসপোর্টের প্রথম অনুরোধ বন্ধ করে একই upload আবার পাঠানো হয়েছে। PDF গঠন disposable parser test-এ যাচাই হয়েছে। |
| D | Chromium simulated video device-এ অনুমতি ব্যর্থতা, পুনরায় চেষ্টা, capture, preview, retake ও server-এ JPEG জমা পাস। বাস্তব ক্যামেরার পরীক্ষা বাকি। |
| E–F | দুই বর্তমান verified নথিতে কাজ অপেক্ষমাণ ছিল। তৃতীয়টি অনুমোদনের পর collection task নিজে থেকে শেষ হয়েছে। |
| G | ছবি প্রত্যাখ্যাত হলে কেবল সেই স্লটে নতুন revision জমা দিতে হয়েছে। আগের পাসপোর্টের verification সংরক্ষিত। |
| H | অন্য Partner object access বা capture ticket নিতে পারেননি। পৃথক store/API পরীক্ষায় foreign upload ও verification প্রত্যাখ্যাত হয়েছে। |
| I | একই চূড়ান্ত সিদ্ধান্তের সমান্তরাল HTTP অনুরোধ একই payable reference দিয়েছে। স্বতন্ত্র OS worker ও native PostgreSQL fixture-এ এক completion ও এক payable প্রমাণিত। |
| J | দ্বিতীয় অর্ডার অন্য Partner-কে পুনরায় বরাদ্দ হলে পুরোনো Partner capture access প্রত্যাখ্যাত হয়েছে। ইস্যু করা object handle expiry, replay, superseded revision ও reassignment-এর পরে নিষিদ্ধ হওয়ার পরীক্ষা পাস। |
| K–L | Customer নিজের কাজের document milestone দেখেছেন। Manager সংশোধনের প্রয়োজনীয় কাজ Exception Queue-তে পেয়েছেন। |

## Build ও সমন্বয়

- আগের gate **৯৪/৯৪**, চূড়ান্ত **১০৮/১০৮** automated tests। নতুন ১৪ পরীক্ষায় file validation, local scope, PostgreSQL RLS/parallel verification ও SQLite revision concurrency আছে।
- নথি, নির্দেশিত ক্যামেরা, Manager exceptions ও Customer progress Chromium-এ ৩২০, ৩৭৫, ৩৯০ ও ৭৬৮ পিক্সেলে **১৬/১৬** layout পাস। সার্ভারে নথি সংরক্ষণের ফল ও A–L স্থানীয় workflow একই application source-এর বিচ্ছিন্ন নমুনা checkout-এ যাচাই হয়েছে।
- Next.js production build, TypeScript ও changed-source ESLint পাস। পরীক্ষিত application revision `a4e6f26c`। পরের অভিন্ন application source-এর commit-এ শুধু browser test stabilizations ও এই হ্যান্ডঅফ যুক্ত হয়েছে। Local production-mode build-এ পাঁচটি document/guide page ও দুইটি document API অনুরোধ HTTP 404।
- Primary-র পূর্ববর্তী ১,৪৪৭টি untracked entry ও চারটি modified tracked file-এর সম্মিলিত digest `da4624324692668349e7b09db7124ce0d87015935ed19643c9faf2c26c0ade0e` মিলেছে। GitHub main `89d9dfee` ও PR #20 `3ebd5d63`। Primary এবং Medical worktree সমন্বিত ও মূল development server চালু।
- প্রমাণের ফোল্ডার `/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-sprint25-local/`। পরিবর্তিত ফাইলের তালিকা `CHANGED-FILES.txt`। পুরো browser flow `tests/medical/document-portal.browser.mjs`-এ।

Sprint 25 LOCAL COMPLETE। বাস্তব processing চালুর আগে hosted identity ও private Storage policy, অনুমোদিত scanner/OCR থাকলে তার scope, বাস্তব capture/device tests, retention ও clinical authenticity criteria যাচাই বাকি। Sprint 26-এর জন্য stable task/payable key ও correction hold প্রস্তুত। Sprint 26 শুরু হয়নি।
