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

## Phase 3 recovery decision · 25 November 2026

**NO-GO for hosted execution.** Central has a current, paid seven-day database recovery window. A current, independently recoverable copy of private object bytes and its recovery access have not been established. **Full Restore Rehearsal Waived by Owner — Not Verified.** The historical waiver covers the earlier rehearsal only.

### Database recovery

| Read-only evidence | Result |
|---|---|
| Project and backup catalog | Authenticated Supabase CLI 2.88.0 and direct Management API GET for project qxuxaymcsrjpzjserwzd, PROBASH LINK Central, ap-southeast-1. At 2026-11-25 05:32:52 UTC / 11:32:52 Dhaka, PITR and WAL-G were enabled. |
| Provider recovery bounds | Earliest **18 November 17:17:16 UTC / 23:17:16 Dhaka**. Latest **25 November 05:31:32 UTC / 11:31:32 Dhaka**. This was 80 seconds before the observation. A preceding independent CLI read at 05:30:38 UTC returned 05:29:32 UTC as its latest point, confirming that the catalog advanced. |
| Retention and last successful backup | The selected billing add-on was pitr_7, 7 days. The provider listed zero individual daily backup records. The last *available recovery point* is verified above. This endpoint does not return a successful base-backup job ID or completion timestamp. Supabase replaces the separate daily-backup offering when PITR is enabled. [Provider backup behavior and API](https://supabase.com/docs/guides/platform/backups) |
| Recovery authority | The signed-in Management API profile matched an organization member by exact provider identity, account handle alwafint, organization role Owner, MFA enabled. Two other members hold Owner and Administrator. This corroborates account-level recovery administration and metadata read access. The provider profile does not establish that Miraj is the individual controlling this account for this window. No restore was initiated. Miraj's window-specific nomination and other developers' stand-down are still required. [Supabase role scope](https://supabase.com/docs/guides/platform/access-control) |
| Timing and limitations | The provider reports a recovery point, not an isolated restore result or a measured RPO/RTO. A live restore can interrupt service and rewind later legitimate writes. Restore duration, Auth/privileged-role reconstruction, object recovery and a compatible isolated destination remain unverified for this candidate. Prefer withdrawal of new access and forward repair for a post-commit incident. |

Repeat the read-only checks immediately before any separately authorized window. Name a UTC database checkpoint from the pre-change read-only snapshot. Capture the operator, exact target, branch/commit/tree/bundle, ACL and policy fingerprints, counts, ledger/receipt control totals and a private object-manifest identifier. Wait until the provider's returned earliest/latest range **contains that exact checkpoint**. A rolling window observed earlier cannot cover a future checkpoint. Record the actual latest point, its lag and release hold decision. A restore to production, copying real records and creating a new recovery destination each require separate scope and approval.

### Private object recovery

At 05:31:32 UTC a metadata-only query counted **41 private buckets, zero public buckets, 10,273 object catalog rows and 1,973,982,098 cataloged bytes**. Every row had size, Storage version and an existing bucket association. Central-service-documents and probashlink-customer-documents were private with zero catalog rows. The proposed medical-collection-private bucket was absent. Storage objects had 42 policies, including 20 restrictive policies. The two existing Central/customer document guards were restrictive ALL policies. No business document contents or keys were retrieved.

The pinned [Storage SQL](gate-b-storage.sql) inserts one new bucket and a restrictive policy with predicate bucket_id <> 'medical-collection-private'. Every one of the 10,273 existing object rows satisfied that predicate; none had NULL or missing bucket references. The SQL does not update existing bucket rows, replace existing policy definitions or write to storage.objects. In the new workflow, opaque object UUIDs bind to company/order, assignment, slot, intake source, revision and SHA-256. The SQL's new access/revision metadata remains distinct from the physical object bytes.

The inspected catalog contained no matching object backup/version archive relations and no active cron job identifiable as a backup or Storage mirror under the metadata filters. External backup services are outside those catalogs. Supabase states its database backups contain Storage metadata only and its Storage S3 interface does not support bucket versioning. The version column is an object metadata field. It supplies no independently recoverable prior bytes or deletion recovery. [Database backup scope](https://supabase.com/docs/guides/platform/backups) · [Supabase Storage S3 compatibility](https://supabase.com/docs/guides/storage/s3/compatibility)

The October 30 cleanup archive covered a selected historical subset. The November 24 encrypted six-bucket exercise proved restoration of six synthetic objects with matching digests and database references. The separate approved isolated VM exercise stopped before copying production bytes or restoring a production-derived database. These receipts establish historical or synthetic coverage only. [Sprint 19 recovery record](../../handoff/batch-02-sprint-19/recovery.md) · [November 24 isolated recovery outcome](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/sprint-20-authorized-recovery-20261124/RESULT.md>)

**Missing private recovery evidence.** Obtain the protected backup reference and source cutoff, encrypted independent byte destination, retention and key custodian, recorded backup/restore permissions, and an exact manifest linking versions/digests to agency and parent records. Show a restore from that backup into an approved isolated private target with matching bytes, record links and access-denial controls. The local [manifest and independent byte-tree verifier](../../scripts/verify-agency-storage-restore.py) is available for the appropriate separately authorized archive. Maintain a documented method for newly created Medical objects and revisions before accepting any real bytes. The Phase 3 inventory did not establish current backup coverage, a destination, or Miraj's access to the destination and decryption keys. Keep the hosted change on hold until these dependencies are met and rechecked.
