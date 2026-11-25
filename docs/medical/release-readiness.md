# Batch 03 · Release readiness

**Local application candidate** `640da28515246a817366fe9b5e4aadf408623398`

**Application candidate tree** `7d2c383f541f95a7c68500e72cb2aae49f21281b`

The final synchronized documentation and test head is in the [release manifest](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-sprint30-local/release-candidate.json>). The only runtime delta from accepted UI source is the local Medical Operations session/store ordering fix. This is a local delivery checkpoint with Medical hosted activation gated.

## Source and deployment comparison

- GitHub `main` `89d9dfee3f7ccac43e3c12457e9a116ad02b84dc` is an ancestor of the local candidate.
- Read-only Vercel deployment metadata for `probashlink.com` resolves to READY deployment `dpl_7gSSouwhPG6boiGmokXJqDzNW6Lb`, with Git source `main` at the same SHA. This is source comparison, not authorization or business acceptance for the live system.
- PR #20 remains at `3ebd5d638be4b9d10c272d223e27c4660602f4f6`. The Batch 02 protected release worktree and five-company candidate `db18f766` remain separately available. A shared release still needs an exact reviewed source selection. The local branch contains earlier consolidated Batch 01/02 work as well as Batch 03.
- Patch-equivalent developer commits `f36c344a` and `1cf9f9fa` are in the candidate's patch history. The separate `7258165e` CLAUDE guidance commit and PR #20 release branch remain preserved on their refs. No shared refs or provider setting were edited.

## Gate matrix

| Gate | Classification | Evidence or prerequisite |
|---|---|---|
| A. Local engineering | VERIFIED LOCAL | [Sprint 30 results](sprint-30.md) and [acceptance matrix](final-acceptance.md). |
| B. Hosted infrastructure | BLOCKED | Hosted identity and Medical sector grants, canonical order/task mapping, independently proven private Storage and screening, Central Finance adapter, payment provider verification, Meta consent/template/authority, migration integration and staged verification. |
| C. Business and compliance | PENDING | Provider authority, approved Home Service coverage and pricing, local operational rules, refund and retention approval. BDT 20,000 / 8,500 / 1,500 / 10,000 and BDT 500 cap are proposed business contracts. |
| D. Full Medical Processing | DEFERRED BY OWNER | Detailed Sprint 27 backend scope and authority decisions. Four-stage frontend remains available in the local preview. |
| E. Production authorization | PENDING | Explicit owner approval of the exact tree, PR, migration checksums, identity assignments, deployment window, sole coordinated release operator and approved rollback deployment. |

## Migration inventory and prerequisites

The five SQL files below are design-review inputs. Their actual review schemas, versioned SHA-256 hashes and disposable results are recorded in the [SQL inventory](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-sprint30-local/database/sql-review-manifest.json>). No new executable hosted Medical migration was introduced.

| Sequence | Review SQL | Authority needed before generating a hosted migration |
|---|---|---|
| 0 | Canonical Auth, organization, Medical order and Partner identity | Verified identities, single active Manager, order/sector/agency mapping, locally rehearsed role grants and canonical authority adapters. |
| 1 | [Assignment and reservation](assignment-reservation-proposal.sql) | Authoritative feasible service, coverage and live capacity, stable order and reservation keys, bounded worker. |
| 2 | [Document revisions](document-revision-proposal.sql) | Canonical task, current assignment, independent reviewer, private gateway, scanner or quarantine policy and access audit. |
| 3 | [Payment and settlement](payment-settlement-proposal.sql) | Actual Medical references, verified provider evidence, exact BDT amounts, existing Central ledger and receipt integration with original collector and three independent actors. |
| 4 | [Marketing and communications](marketing-communication-proposal.sql) | Approved single WABA/sender templates, purpose-scoped consent, no advertising publication, durable event/queue/Audit and Workflow review. |
| 5 | [Operations](operations-proposal.sql) | Attested source evidence and limited Manager delegation, Master critical visibility, immutable audit. |

Resolve the UUID and opaque Medical ID contracts before binding foreign keys. Inventory indexes and rehearse actual query plans under correct RLS claims, including the child lookup/index review in the database evidence. Add migration tests for realistic existing schemas, in-flight writes, replay, narrow grants and pre/post readback. Production snapshots and sample data require separate authorization. Do not repoint the old passport receipt writer to Medical orders.

## Configuration names and modes

- Development fixture: `NODE_ENV`, `APP_ENV`, `PL_MEDICAL_LOCAL_PREVIEW`, `PROBASHLINK_LOCAL_READ_ONLY`, `APP_ORIGIN`. Optional synthetic pricing knobs are `PL_MEDICAL_LOCAL_PRICE` and `PL_MEDICAL_LOCAL_DOCUMENT_FEE_MINOR`. Exact loopback, development and local authorization checks are enforced in code.
- Existing public/Supabase integration: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or compatibility `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Provider or server credentials stay in existing server-owned integration configuration, never as public client parameters.
- Preserve the established Central `PROBASHLINK_DATABASE_MODE`, `PROBASHLINK_CENTRAL_WRITES_ENABLED`, `PROBASHLINK_COMMUNICATION_MODE` and `PROBASHLINK_COMMUNICATION_WRITES_ENABLED` under their current release authorization. Production has no Medical activation flag supplied by this milestone. A hosted adapter must use a separately reviewed configuration contract.
- Current ignored `.env.local` has mode `0644` and contains nonpublic configuration. Owner should approve restricting local file mode after reviewing local group access. Existing contents and mode were preserved. Historical provider exposure requires separate containment evidence. Candidate/source credential checks never prove the provider revoked a credential.

## Deployment and smoke plan after approval

1. Re-fetch eligible ref heads and verify domain owner, live source, sole release operator and deployment automation coordination. Pin the proposed PR merge tree and separately establish an after-migration-compatible fallback deployment.
2. In approved staging, establish the reviewed canonical adapters, bounded grants, SQL checksums and recovery point. Exercise least privilege and the positive synthetic acceptance paths before enabling any business path.
3. Prepare matching production build through the reviewed Git integration. Verify its exact source and protection. Promote only during the separately authorized window. Medical preview entry points and fixture API remain disabled.
4. Use separately approved identities and fixture-compatible verification to confirm the Homepage, Login, existing Master/Agency/Staff/Finance, precise agency isolation, scoped Money Receipt read, private file access, and scheduled-job holds.
5. With additional Medical activation approval, confirm properly authorized identity, owned/assigned records, immutable receipt references, outbox/consent and ID-bound audit. Start only the authorized operational scope. Capture business and hosted Gate B readbacks before changing the status.
6. If smoke tests fail, use the [targeted rollback plan](rollback-plan.md). Preserve confirmed receipts, orders, documents and audit. Separate frontend rollback from database safety.

No push, PR update, deployment, payment or message is part of this handoff.

## Gate B assessment · 25 November 2026

Gate A remains VERIFIED LOCAL. Gate B assessment and a five-file disposable rehearsal are complete at the scope documented in the [assessment](gate-b-hosted-assessment.md) and [manifest](gate-b-migration-manifest.md). Hosted Medical activation remains BLOCKED. The review schemas require missing identity, authorization and service adapters. The [acceptance matrix](gate-b-acceptance.md) distinguishes verified hosted metadata from executable controls. The [owner decision](gate-b-owner-approval.md) covers the next bounded local integration package. Keep the Batch 01/02 release independent.

## Gate B Phase 2 · local integration

The [Phase 2 report](gate-b-phase-2.md) supersedes the earlier request for permission to implement locally. See the [updated SQL manifest](gate-b-migration-manifest.md), [acceptance evidence](gate-b-acceptance.md) and [bounded owner decision](gate-b-owner-approval.md) before selecting any hosted operation. Preserve the distinct Batch 01/02 release branches. Local conflict reconciliation and disposable integration do not promote the application or activate the Medical service.
