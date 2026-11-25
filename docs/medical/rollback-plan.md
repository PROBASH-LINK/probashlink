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
