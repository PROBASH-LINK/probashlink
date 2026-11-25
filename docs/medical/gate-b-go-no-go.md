# Gate B Phase 3 · GO / NO-GO

**NO-GO · ২৫ নভেম্বর ২০২৬।** VERIFIED একটি row-তে বর্ণিত evidence-টুকুর জন্য প্রযোজ্য। প্রতিটি বাধ্যতামূলক শর্ত মেটার আগে execution approval চাওয়া যাবে না।

| # | শর্ত | সিদ্ধান্ত | প্রমাণ বা অবশিষ্ট কাজ |
|---|---|---|---|
| 1 | Exact candidate and tree | VERIFIED | দুই checkout-এর accepted commit/tree এবং Git blobs মেলে। |
| 2 | Exact atomic SQL | VERIFIED | ৮২,০৬৮ bytes, stored ও regenerated package byte-for-byte মেলে। |
| 3 | Six-source manifest | VERIFIED | নির্ধারিত ক্রমে ছয়টি source hash ও একটি BEGIN/COMMIT। |
| 4 | Hosted schema compatibility | VERIFIED | বর্তমান Central catalog, target name collision ও native constraints-এর preflight মেলে। Window-তে আবার পরীক্ষা আবশ্যক। |
| 5 | Migration history | VERIFIED | ২৭৩টি record, সর্বশেষ 20261124191914। সরাসরি file execution প্রস্তাবে ledger insert নেই। |
| 6 | Authority compatibility | VERIFIED | পাঁচটি agency/company key ও existing Auth/S11 sources মেলে। DB role capability এবং ব্যক্তিগত operator entitlement পৃথক। |
| 7 | Finance reader hashes | VERIFIED | দুটি বর্তমান reader frozen pre-hash মেলে। Native chart AL ISLAH scope-এ। |
| 8 | Existing receipt preservation | VERIFIED | Exact DDL ও আগের গণিত-সহ disposable sentinel/replay evidence মেলে। আগাম hosted outcome অনুমান করা হয়নি। |
| 9 | Database backup and PITR execution checkpoint | BLOCKED | PITR/WAL-G ও recoverable timestamps যাচাই হয়েছে। Dated fresh checkpoint, নির্দিষ্ট ব্যক্তির recovery access ও support handoff ছাড়া execution প্রস্তুত নয়। |
| 10 | Private-object recovery | BLOCKED | Private bytes এবং object-to-record mapping-এর recoverable coverage ও recovery authority-এর প্রমাণ প্রয়োজন। |
| 11 | Lock and timeout safety | VERIFIED | 2s lock timeout, 30s প্রতি statement, contention-এ full rollback প্রমাণিত। Sample-এ lock নেই; চলমান বা পরবর্তী window-র নিশ্চয়তা নয়। |
| 12 | Batch 01–02 compatibility and sequencing | VERIFIED | পূর্বশর্ত migration 20261124040545 Central-এ আছে। Live ও intended release-এর RPC signature/shape সংরক্ষিত; পুরোনো reader SQL replay নিষিদ্ধ। Hosted post-DDL runtime পরীক্ষা পরে, window freeze আলাদা শর্ত। |
| 13 | Other developer and automation coordination | BLOCKED | দুই OWNER ও দুই DEVELOPER, Git/cron automation; নতুন লিখিত freeze বা handoff নেই। |
| 14 | Single authorized operator | BLOCKED | Miraj প্রস্তাবিত। Attributable SQL executor, recovery initiation এবং একক execution responsibility একই window-তে প্রতিষ্ঠা বাকি। |
| 15 | Date and window | PENDING OWNER DECISION | ২৬ নভেম্বর ২০২৬ ০২:০০–০৪:০০ Asia/Dhaka শুধু প্রস্তাব। Operator ও recovery support-এর উপস্থিতিও নিশ্চিত করতে হবে। |
| 16 | Hosted activation disabled | VERIFIED | বর্তমান public Medical guards বন্ধ। Exact DDL-এ tenant keys ও private bucket তৈরি হয়, বাস্তব actor/grant/merchant, provider job বা traffic activation seed হয় না। |
| 17 | Post-execution acceptance plan | VERIFIED | Runbook-এ transaction status, RLS/ACL, bucket, modified reader hashes, unchanged legacy objects, cutoff totals, migration history ও website health-এর পরীক্ষা আছে। |
| 18 | Rollback and forward recovery plan | VERIFIED | Pre-commit rollback, ambiguous commit inspection, bounded retry ও post-commit approved forward repair পদ্ধতি নির্দিষ্ট। বাস্তব recovery readiness উপরের দুই আলাদা শর্তে সীমাবদ্ধ। |

[Central preflight](gate-b-preflight.md) · [Recovery evidence](rollback-plan.md) · [Release coordination](release-readiness.md) · [Operator runbook](gate-b-execution-runbook.md) · [Exact manifest](gate-b-phase-3-approval.json)
