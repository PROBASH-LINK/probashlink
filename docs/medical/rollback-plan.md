# Batch 03 · Recovery and rollback plan

## Current local checkpoint

- Both Medical checkouts retain their pre-Sprint-30 commit `2d3f3422` in history. Use the full recorded SHA from the release manifest as the comparison or isolated reproduction point. Keep developer changes and generated environment files in place.
- Local verification and browser writes used disposable directories, synthetic sessions and loopback. The primary server was left running. Session, payment, document, notification and exception fixtures are independent of real business data.
- A source restart must preserve the project safe loopback launcher and configuration. Check the listener working directory and use the verified Git tree before comparing a regression.

## Stop conditions

Pause affected traffic on identity or sector isolation failures, canonical mapping errors, duplicate or mismatched verified receipts, active document leakage, unexpected provider sends, unavailable legacy dashboards or inability to validate fallback compatibility. Record the exact deployed commit and time boundary. Keep the original signed evidence and idempotency keys. Use [release readiness](release-readiness.md) for the approval scope.

## Approved hosted rollback sequence

1. Under a fresh explicit rollback approval, disable the reviewed Medical entry points and hold the specific Medical queue. Drain or account for operations already in progress. Retain session/audit evidence, document associations, outbox leases and settlement references. Confirm regular staff/Recruiting Agency routes still operate under their original scope.
2. Reconfirm the actual intended fallback deployment and its original Git source, exact access properties, deployed services and compatibility with current stored records. The current production deployment is a read-only observation, not a verified after-Medical fallback.
3. Roll back frontend via the provider operation if authorized. Renew safe routing and confirm the domain reads back the approved fallback source. Do not use app rollback as a database rollback.
4. If a schema action is necessary, use only the reviewed fingerprints and previously exercised withdrawal of new entry points or grants. Preserve additive tables, documents, original payment and receipt rows, valid post-release writes and audit. Recover data to an approved isolated restore point first. Compare before any data promotion.
5. Reconcile settled and pending transactions from canonical evidence, preserving owner approvals and event IDs. Reopen processing only after the failed check has a verified resolution and new owner approval.

## Recovery evidence and boundaries

Local proofs cover interrupted customer submit and replay, concurrent assignment reservation and expiry, interrupted upload and replacement, three-current-document completion and one payable, signed mock payment retries and transaction rollback, bounded communication retry/opt-out, and expiry of temporary Manager delegation. The manifest references exact test evidence. A historical owner-waived full production restore rehearsal has not been replaced by these local proofs. No production restore, provider rollback, write quiescence or data recovery operation was exercised in Sprint 30. Verify available PITR and separately approved storage-object recovery before hosted activation.

## Gate B recovery checkpoints · 25 November 2026

Use the [migration manifest](gate-b-migration-manifest.md) for statement boundaries and expected objects. Before a hosted window, capture the fresh main, live alias and source, exact DDL hashes, pre-change ACL/policy and index definitions, validated backup/PITR point and a separate object-recovery reference. Assign one named operator. The historical full restore rehearsal remains owner-waived and unverified.

If preflight fails, stop before DDL. On lock timeout, roll back the active transaction and identify any earlier committed package by catalog fingerprint. After commit, disable only new entry points, pause their workers and lock down newly granted access through the reviewed recovery change. Preserve valid writes, evidence, receipt and ledger references, queue deduplication keys, previous document revisions and all legacy objects. Reconcile the last successful step before retrying. Restore backups first to an isolated target; compare records and object revision references before any separately authorized data repair. A domain rollback requires a separately approved, healthy deployment compatible with the retained additive schema. Historical Batch 01/02 fallback URLs do not identify a future Batch 03 rollback release.

## Phase 2 · হোস্টেড execution-এর পূর্বশর্ত ও recovery

[Phase 2 candidate](gate-b-phase-2.md) এবং [বর্তমান package manifest](gate-b-migration-manifest.md) একসঙ্গে পরীক্ষা করতে হবে। DDL-এর আগে Central schema, function/trigger/constraint definitions, receipt totals ও legacy report baseline সীমিত-অধিকারের operator দিয়ে যাচাই করতে হবে। Backup/PITR সময় ও isolated recovery destination নথিভুক্ত করতে হবে। Object bytes ফিরিয়ে আনতে আলাদাভাবে bucket inventory, revision mapping, checksum ও restore access প্রমাণ লাগবে। Synthetic native restore ঐতিহাসিক full restore waiver-এর বিকল্প প্রমাণ দেয় না।

একটি atomic transaction-এ package চালানো যাবে কেবল checksum ও source condition মিললে। Lock timeout বা drift হলে transaction rollback করে operator catalog ও native receipt sentinel আবার পরীক্ষা করবেন। Commit-এর পর অসামঞ্জস্য পেলে নতুন intake, worker ও writer বন্ধ রেখে নতুন authorization প্রত্যাহারের reviewed change ব্যবহার করতে হবে। নতুন বা পুরোনো journal row, receipt, payment evidence, object revision বা audit মুছে rollback করা যাবে না। পূর্বের receipt trigger বা journal constraint পুনর্বহালের আগে নতুন kind/row-এর সঙ্গে compatibility পরীক্ষা প্রয়োজন। Post-commit আর্থিক সংশোধন হলে immutable original-এর সঙ্গে স্বতন্ত্র অনুমোদিত compensating entry লাগবে।
