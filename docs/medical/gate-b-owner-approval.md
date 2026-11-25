# Batch 03 Medical · Gate B owner decision

**২৫ নভেম্বর ২০২৬ • সিদ্ধান্তের প্রস্তাব** — Gate A গ্রহণ বহাল রাখুন। Gate B-এর লোকাল মহড়া ও read-only assessment গ্রহণ করে কেবল পরবর্তী লোকাল integration candidate তৈরির অনুমোদন দিন। বর্তমান পাঁচটি SQL hosted-এ চালানোর অনুমোদন চাওয়া হচ্ছে না। এগুলোর checksum fixture-ভিত্তিক প্রস্তাব শনাক্ত করে। কার্যকর hosted migration-এর checksum এখনও নির্ধারিত হয়নি।

## Scope and change control

| Item | Decision boundary |
|---|---|
| Accepted application | Tested commit `640da28515246a817366fe9b5e4aadf408623398`; Gate A candidate `91aef5d7d1b06c2a4e786fd1f4afe9b5548324b8`, tree `16df3531f39c9c1ec203b2f1306e48abd9f80d22`. |
| Local work proposed for approval | Produce versioned additive authority, ownership, assignment and canonical ID bindings; document gateway/screening adapter; immutable finance-to-receipt mapping; verified provider and official Meta contracts. Exercise using disposable identities and records. Record new hashes and tests. |
| Potential later hosted scope | Only in central project `qxuxaymcsrjpzjserwzd`: add reviewed Medical objects and scoped policies, connect existing private infrastructure and existing writers using approved bindings. Restrict endpoints to verified actors. No backfill of historical records in the proposed scope. A new table/policy/role/bucket, service grant or writer needs its exact DDL, intended caller and revocation plan in the final change manifest. |
| Release operator | One named operator using an individually attributable account with narrowly granted privileges. Owner nominates the operator; no identity or authority has been assigned. Finance maker, checker and poster remain independent of release duties. |
| Window | Proposed two-hour maintenance window, 02:00–04:00 Asia/Dhaka, on an owner-selected date after Batch 01/02 reconciliation. This is a scheduling allowance, not an estimate of hosted DDL duration. Record starting baseline, on-call owner, contention threshold, rollback target and stop time before approval. |
| Release dependencies | PR #20 is a separate draft. Resolve real branch conflicts, compare with moving main and live domain, run affected regressions, obtain exact tree and backup evidence. Select scope explicitly before any hosted write. Keep the seven roles, five dashboards and existing Google/staff access. |
| Operational activation | Keep local fixture paths, credentials, flags, notifications, provider payment, posting, clinical processing and Medical onboarding disabled in hosted environments. Scope later staging tests separately, with synthetic data and disconnected external transports. Production migration and application release require explicit decisions on the final artifacts. |

## Required evidence before a hosted decision

1. Approve canonical verified customer/order and staff/institution/agency/sector relations and stable order/receipt keys. Exercise role denial, session revocation, expiry and assignment withdrawal on the final schema.
2. Agree document format/size behavior for camera and gallery. Test private upload, quarantine, revision switching, short-lived access and access audit, using synthetic objects. Establish object recovery separately from database backup.
3. Identify the authorized Central writer and its accepted order, collector, currency, refund and posting inputs. Obtain provider sandbox capability, verified payment-to-order matching and replay evidence. Match each intended notification to official template/locale/status, sender authority, opt-in and opt-out. Keep missing integrations disabled.
4. Rehearse the actual deployable migrations against a disposable sanitized schema with production-equivalent grants and lock settings. Record exact SHA-256, before/after catalogs, existing-record preservation, writer idempotency and roll-forward results. Review all remaining acceptance matrix blockers.
5. Verify backup age/PITR coverage, ability to recover to an isolated destination, private object version recovery and the previous deployment's compatibility after additive changes. Record the owner's earlier full restore rehearsal waiver as unverified. Publish a reconciled, hash-pinned change manifest for explicit authorization.

**Owner decision requested:** approve the bounded local integration work above, retaining the hosted hold. Enter the operator and date only when actual hosted artifacts are ready for review. The current recommendation for hosted execution is **HOLD**.

[Hosted assessment](gate-b-hosted-assessment.md) · [Migration manifest](gate-b-migration-manifest.md) · [Security acceptance](gate-b-acceptance.md) · [Recovery](rollback-plan.md)
