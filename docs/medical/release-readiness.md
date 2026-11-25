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

## Phase 3 · Release coordination and operator check · 25 November 2026

**NO-GO for the proposed 26 November 2026, 02:00–04:00 Asia/Dhaka window (25 November, 20:00–22:00 UTC).** This date is a proposal. The owner has not selected it. Two deployment-capable Vercel owners remain, an integration can write deployments, and no current agreement reserves this window across the release teams. Miraj's individual Central SQL and recovery authority and availability require evidence.

### Current Git and customer traffic

| Read-only evidence | Observation |
| --- | --- |
| GitHub | `main` is `89d9dfee3f7ccac43e3c12457e9a116ad02b84dc`, tree `b6283a8dfec53b5887170d64a56d9eb25b9569b2`. PR #20 is open and draft, head `3ebd5d638be4b9d10c272d223e27c4660602f4f6`, tree `0387b94f42d2b44d4d028c4b5a4bf3efe97f3ae7`. Remote refs and PR state supersede older SHAs in the PR description. Open PRs #18, #12 and #10 cover organization and communications work. |
| Production | Vercel deployment-by-host and project-scoped alias records both resolved `probashlink.com` to READY `dpl_7gSSouwhPG6boiGmokXJqDzNW6Lb`, Git source `main` at `89d9dfee…`. The project has 14 verified domains, 13 redirecting to the canonical domain. Previous handoffs referring to `dpl_2BB6YTM2o8kcxf3c1fMwhGo1eGNx` describe earlier domain routing. |
| Intended Batch 01–02 pair | Forward `3ebd5d638be4b9d10c272d223e27c4660602f4f6` / `dpl_2fRqXZmVyGYy7VcLVNwM2p9n73YJ`; fallback `c82997d3638dce1d40183430147c7743a9139162`, tree `e3409c362e529db77820c1f8ace082718b0295a1` / `dpl_HU9o6WJCjs2NFPo4yk6bMnLvvsTY`. Both IDs returned READY. Their provider Git metadata was empty. Commit attribution comes from the recorded 2,064-file source parity for each upload. Current canonical traffic goes to a third deployment. |
| Protected staging and Medical | Keep the earlier Phase 04 pair, current protected pair and Medical simulation distinct. The 16-conflict resolution at detached `daf939a9b216` remains local. Promotion, signed business acceptance and migration authority have separate gates. |

The Phase 04 evidence records a sole-owner Vercel check on 24 November at 14:18 Dhaka following a 45-minute approval. The later integrated release selected the pair above. Neither historical operator handoff reserves a new database window. [Phase 04 record](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/final-production-phase-04-20261124/final-command/RESULT.md>) · [Integrated release record](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/final-integrated-20261125/go-live/RESULT.md>) · [Current PR](https://github.com/PROBASH-LINK/probashlink/pull/20)

### Database sequencing and website compatibility

Central migration history already contains `20261124040545`. At 11:31 Dhaka the deployed daily reader's SHA-256 was `913551094972ba654d9f6427d3ebdca172811db4135a3d61dc2890a14a6c35f5` and the Master receipt reader's SHA-256 was `3f0eb9e606152932204712e73b2f0022a8f53c6b7019d49400cc1bf638bc86b9`. These are the exact two required inputs for the proposed Medical package. The public daily reader has the same RPC arguments on the live and proposed web sources. The intended forward and fallback trees have identical daily and Master Finance call sites and identical receipt migration source. The intended Master route also uses `master_company_finance_receipts(text,text)`. The Medical transaction keeps both RPC signatures and response contracts, excludes newly marked Medical receipts from Recruiting totals, and repins the Master reader to the revised daily definition.

A Phase 3 disposable PGlite check used all seven exact definition-only Finance dependencies, the actual PR #20 receipt migration, the Medical package's byte-exact `DO $report_compat$` block, and one extra unowned synthetic approved Medical receipt. The PR #20 Finance regression passed **one test with all 95 agency/country selections**, populated BDT cases, missing ownership, ACL denial and definition-drift checks. No hosted business records were queried for this test. The earlier native Phase 2 test exercised the live daily aggregate clause against mixed receipt types. End-to-end verification of the websites against hosted post-DDL state is pending.

**The database order is strict. Its prerequisite is already installed.** Promoting the Batch 01–02 website first is not a demonstrated requirement for this dormant Medical migration. PR #20's historical SQL uses `CREATE FUNCTION`, aborts if the Master reader already exists, and embeds the old daily hash. Do not replay it or reinstate an older reader after the Medical pair. An independent release that intends to replace either reader, restore Central, run a database rollback or alter Finance routing must go through a fresh compatibility decision before either stream proceeds. A normal application-only rollout preserving those database definitions presents a coordination dependency. [Receipt migration](../../supabase/migrations/20261124040545_master_company_finance_receipts.sql) · [Medical reader guards](gate-b-finance-writer.sql)

### Operator, automation and timing

- Vercel's current authenticated account was `probash-link`. The team returned **two OWNERs and two DEVELOPERs**. The creator of the currently routed Git deployment is the other owner account; the two intended uploads list `probash-link`. These are account identities. Their presence does not establish Miraj's exclusive access, Central database identity or ability to activate recovery.
- The Vercel project-scoped webhook list was empty. The team Supabase integration reported `read-write:deployment`, `read-write:deployment-check` and `read-write:project-env-vars`. Git integration actually built the live main commit. Both reviewed branches have zero tracked GitHub Actions workflow files; the PR-head Actions read returned zero pull-request-triggered runs. The separate Vercel BUILDING, QUEUED and INITIALIZING queries returned zero at the observation. There was no local Codex automation directory. These snapshots cannot prevent a later Git push, CLI release, integration action or another operator's session.
- Both web sources schedule seven Vercel routes every minute including `/api/cron/central-medical`. Its code may inspect existing company delivery work when enabled. Seven Central `pg_cron` jobs are active every minute, covering existing AI/WhatsApp dispatch and cleanup. These lookups read schedules only. No job was fired or paused. One native receipt post occurred in the preceding 24 hours. Zero native receipt posts fell in the same local 02:00–04:00 interval over the preceding seven days. The sampled Central connection saw no other active backend and no waiting relation lock on native receipts/journal. These limited observations cannot establish a quiet future interval or an absence of other financial workflows.
- Before a new approval, identify Miraj's individually attributable Central and recovery access, obtain release-owner and developer acknowledgement for a precise interval, identify and quiesce any overlapping DDL/deploy/admin work, and name recovery support with coverage. Preserve routine agency jobs unless a specific approved containment is needed. Recheck aliases, Git heads, actual deploy and migration activity, report pins, locks, business traffic, recovery checkpoint and private-object recovery immediately before starting. No ACL, scheduling, permission, deployment, hosted SQL or PR change was made in this check.
