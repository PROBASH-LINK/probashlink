# Batch 03 Medical · Gate B Phase 3

**২৫ নভেম্বর ২০২৬ · সিদ্ধান্ত NO-GO।** প্রার্থিত SQL এবং Central-এর বর্তমান source একে অপরের সঙ্গে মেলে। Private Storage-এর bytes ও তাদের record mapping পুনরুদ্ধারের প্রমাণ, একজন ব্যক্তির নামে execution/recovery handoff এবং conflicting changes ঠেকানোর dated coordination এখনও দরকার। Hosted execution বা Medical activation অনুমোদিত হয়নি।

| যাচাইকৃত পরিচয় | মান |
|---|---|
| Target | PROBASH LINK Central · qxuxaymcsrjpzjserwzd · ap-southeast-1 |
| Accepted source | 6010d49fba1dbcbdddbc66f277d57f5773ad2670 |
| Accepted tree | d338b63405f37846a89b233d5b9f7e58a4d3bb29 |
| একমাত্র executable artifact | output/medical-gate-b-phase2-20261125/medical-integration.sql · 82,068 bytes |
| SHA-256 | 566dbd251baaefe5b13be09310b4ced82240f3f69c1fc2603f1c4614237a2529 |
| Operator ও window | Miraj প্রস্তাবিত; ২৬ নভেম্বর ২০২৬, ০২:০০–০৪:০০ Asia/Dhaka। তারিখ ও staffing মালিক নিশ্চিত করেননি। |

## যা মেলেছে

ছয়টি source-এর order ও hash, stored package এবং পুনর্গঠিত bytes অভিন্ন। Phase 2 final.json-এর ২১টি evidence file hash পুনরায় মিলেছে। PostgreSQL parser-এ এক transaction-এ ১৮৮টি top-level statement আছে। Package ৩১টি নতুন RLS table, পাঁচটি schema, একটি private bucket, একটি সদস্যহীন NOLOGIN evidence role ও সীমিত callable routines প্রস্তুত করে। ব্যক্তির পরিচয় বা merchant seed করে না। পুরোনো receipt trigger পুনর্নির্মাণ, journal CHECK-এর বিস্তৃতি ও দুই native Finance reader-এর definition পরিবর্তন থেকে operational ঝুঁকি আসে। Source substitution হয়নি। [পূর্ণ SQL ও privilege review](gate-b-preflight.md)

Central PostgreSQL 17.12-এ ২৭৩টি migration record; সর্বশেষ 20261124191914। দুটি বর্তমান Finance reader-এর পূর্ণ hash মিলে গেছে। তাদের নতুন hash আগে থেকেই নির্ধারিত আছে। পুরোনো writer chain ও AL ISLAH chart restriction বহাল। ১১:৩১-এর নমুনায় ৬৪৬টি native receipt, ৮৯টি journal entry ও ৫৭টি receipt post ছিল। ভবিষ্যৎ window-তে cutoff ধরে আবার baseline নিতে হবে। সাতটি সক্রিয় cron job প্রতি মিনিটে চলে; গত সাত দিনে ৩৮টি journal entry-এর কোনোটিই রাত ২টা–৪টায় পড়েনি, কিন্তু ৩০ দিনের হিসাবে ওই সময়ে পাঁচটি entry আছে। একবারের lock snapshot দিয়ে রাতের idle window প্রতিষ্ঠিত হয় না।

GitHub main ও লাইভ domain একই commit 89d9dfee-তে, READY deployment dpl_7gSSouwhPG6boiGmokXJqDzNW6Lb। Draft PR #20 head 3ebd5d63। Protected forward ও fallback সংরক্ষিত। ১৬টি conflict-এর আগের local simulation daf939a9-এ বহাল। PR #20-এর database prerequisite Central-এ আছে; dormant SQL-এর আগে website promotion আবশ্যক বলে প্রমাণ পাওয়া যায়নি। পরবর্তী release বা rollback-এ পুরোনো Finance reader পুনঃস্থাপন করলে hash contract ভাঙবে। [Batch 01–02 প্রমাণ ও ক্রম](release-readiness.md)

## কেন window খোলা যাচ্ছে না

- **Database recovery** — সাত দিনের PITR subscription ও WAL-G সক্রিয়। ১১:৩২:৫২ Dhaka-র API sample-এ available range ১৮ নভেম্বর ২৩:১৭:১৬ থেকে ২৫ নভেম্বর ১১:৩১:৩২। সর্বশেষ সফল পৃথক base backup-এর timestamp API প্রকাশ করেনি। Execution-এর ঠিক আগের checkpoint, recovery দায়িত্ব ও support availability এখনো খোলা।
- **Private-object recovery** — ৪১টি bucket private। ১০,২৭৩টি object-এর size metadata মোট ১,৯৭৩,৯৮২,০৯৮ bytes। PITR metadata ফেরাতে পারে; একই cutoff-এ actual bytes, version, record mapping ও authorized restore path-এর প্রমাণ নেই। বর্তমান প্রমাণে পুরো Storage archive ফেরানোর নিশ্চয়তা দেওয়া যায় না। [Recovery evidence](rollback-plan.md)
- **Operator ও coordination** — Management API-তে বর্তমান principal একটি MFA-enabled organization Owner; SQL metadata-তে execution role-এর প্রয়োজনীয় ক্ষমতা পাওয়া গেছে। প্রস্তাবিত Miraj-কে ওই account, recovery authority এবং ওই window-র একক দায়িত্বের সঙ্গে মিলিয়ে signed handoff নেই। Vercel-এ দুই Owner ও দুই Developer। বর্তমান deploy queue খালি থাকলেও নির্ধারিত window-তে release ও conflicting administrative change স্থগিত থাকার প্রমাণ নেই।
- **Owner decision** — Execution date এখনও নির্বাচিত নয়। প্রস্তাবিত দুই ঘণ্টা review ও recovery-সহ সময়ের খসড়া। Technical blockers মিটলে exact target, candidate, SQL digest, operator ও date দিয়ে একবার approval নিতে হবে। বর্তমান অবস্থায় migration approval চাওয়া হচ্ছে না।

## পরবর্তী প্রমাণ

একটি restore-capable operator-এর মাধ্যমে private object backup inventory, checksum/version ও canonical record mapping, coverage/cutoff, retention ও isolated recovery evidence সংগ্রহ করুন। একই operator-এর database execution ও recovery entitlement, Batch 01–02 release lead এবং automation owner-এর dated no-conflict handoff ও support attendance মিলিয়ে নিন। তার পর মালিকের নির্বাচিত window-র ঠিক আগে fresh DB recovery point, locks, traffic ও deployment state পুনরায় যাচাই করুন। পূর্বের full restore rehearsal মালিকের waiver অনুযায়ী অযাচাইকৃত। কোনো backup, session termination, restore, historical migration repair বা hosted change চালানো হয়নি।

[১৮টি সিদ্ধান্ত](gate-b-go-no-go.md) · [Machine-readable approval manifest](gate-b-phase-3-approval.json) · [Phase 4 runbook](gate-b-execution-runbook.md) · [Owner decision](gate-b-owner-approval.md)
