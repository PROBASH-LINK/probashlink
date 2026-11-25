# Medical schema proposal and permission matrix

Design only. No hosted migration, grant, bucket or record is created. Use the existing signed Auth subject and platform/agency grants; never derive authority from role selectors, names, contact details or document contents. Keep the seven platform roles and five dashboard types intact. All case-level joins bind sector, order and where applicable agency or partner. Existing agency services keep their existing authorization.

| Proposed private relation | Binding and integrity |
|---|---|
| medical_orders | Stable order ID, sector, required accountable organization, verified customer subject, optional recruiting agency reference, payment choice, revision. Pay Now and Pay Later share this ID. |
| sector_grants | Verified employee, sector, capability, active term. One accountable active Medical Sector Manager nationwide. No implicit agency-wide grants. |
| diagnostic_partners, partner_memberships | Approved institution/partner and authenticated active member; service, coverage and availability kept separate. |
| assignments, appointments | Bind partner to order and active interval. Record assignment tier, feasibility, confirmation time and configured due time. Invalidate former assignment on reassignment. Reserve slots transactionally. |
| collection_tasks, document_versions | Each task belongs to one assignment/order. Exactly three required kinds: Passport Scan Copy, Passport-size Photo, Guided Camera Photo. Unique (task, kind, version), one current version per kind. Private object key, provenance, verified/rejected state, verifier and time. The guided slot records either direct camera capture or gallery source, with the same independent review and without conferring identity or liveness. |
| clinical_results, clinical_grants, releases | Institution and authorized provider provenance, verification and publication authority, order, revision, purpose, published audience. Collection completion never writes a fitness result. |
| task_payables | Link to central Finance under medical sector + same order. Unique collection task ID, BDT only, total at most 500. No payable for incomplete/rejected tasks; record eligibility separately. Model the payable and its payment as distinct records. |
| complaints, complaint_events | Order owner, assigned operator, configured deadline, escalation history, critical notification and applicable customer confirmation. |
| workflow_events, notification_references | References to the existing Approval, Audit and Official Meta systems; keep personal documents, clinical content and bearer links out of messages and general audit payloads. |

## Server and RLS contracts

Default deny on private tables; grant narrow audited RPCs/handlers, using verified identity and active grants. Storage keys are opaque. Never list the bucket publicly. Check the exact object version against order, task, current assignment, purpose and action before issuing short-lived access. Upload success is not verification. Retire stale uploads and reauthorize on renewal. Project clinical, financial and contact fields separately. An operational list may show status without granting file access.

| Actor | Access | Required denial |
|---|---|---|
| Platform Master | Auditable oversight across authorized sectors | Clinical data absent without explicit clinical purpose/grant |
| Medical manager | Nationwide Medical operations, partner management, complaints | Recruiting agency data, other sectors, unrestricted Finance, independent clinical publication |
| Agency actor | Only explicitly authorized agency operations and records | No nationwide Medical privilege through an agency role |
| External customer | Verified subject bound to own order, separately authorized documents, released result for that owner | Other customer/agency records; unpublished results |
| External partner | Verified approved member and current assigned order/task; minimum necessary contact while authorized | Other assignments, clinical results, unrestricted financial records |
| Document verifier | Explicit scoped capability, current document version and task | No clinical verification or publication through this grant |
| Clinical provider | Verified institution/provider identity plus distinct verification/publication grants and purpose | Operations staff cannot declare fitness; unauthorized or unreleased data withheld |

## Migration sequencing and tests

First create private relations and composite constraints in a disposable database. Enable RLS before exposing any API. Under a task lock, verify the three latest versions and conditional assignment; complete the task, reserve one payable key and append audit/outbox in one transaction. Retry must return the previously reserved payable; payment execution needs its own idempotency and approval. Route status notifications through the single official channel. Unique constraints protect against concurrent writers. Validate reassignment, stale identities, customer/partner mismatches, clinical authority and short-lived storage access under actual RLS before any hosted proposal. Rollback by disabling entry points and revoking new grants while preserving data and audit history.

## Sprint 22 order persistence and integration proposal

For a later hosted migration, bind each order to the verified subject and accountable organization using server-resolved identifiers. Uniquely constrain (organization, subject, creation key). Store a normalized request fingerprint: retries of the same request return the same order, conflicting reuse is rejected. Freeze the accepted quote, currency, terms revision and service availability decision with the order. Future price changes apply only to new accepted quotes. Keep payment, assignment, collection, appointment and clinical release as independent state dimensions.

Commit the order mutation, append-only audit reference and unique notification source key atomically. Restrict drafts and support history to the same owner boundary. Never turn a customer payment choice into a receipt; only a verified Finance event with the correct order, amount, currency and unique evidence can advance payment. Proposed hosted tables require default-deny policies and direct role-based tests. No migration is applied by Sprint 22.

## Sprint 23 partner registry proposal

| Private relation | Proposed constraints and evidence |
|---|---|
| Applications | Verified submitting subject, declared district/locality, status, immutable signed terms revision and timestamp, unique (actor, retry key) and normalized registration/institution identity |
| Institutions and memberships | Approved institution ID, verified owner or member subject, current membership and revocation state. Activation is a dedicated audited operation. |
| License and review evidence | Institution, issuer, normalized registration reference, evidence object version, checking reviewer, reason, decision timestamp and applicable expiry |
| Capabilities and coverage | Service-specific grants tied to authorization evidence; institution and district composite references; applicant-declared locality remains separate from verified service area |
| Availability and capacity | Partner ID, operating intervals and timezone, configured daily limit, reservations and availability revision. A failed or concurrent reservation must preserve the last valid version. |
| Tasks, complaints and compensation | Reuse assignment, collection, auditable complaint events and Central Finance's unique payable reference. Keep complaint observations and responses separate from signed decisions. |
| Audit and notices | Append audit and source-keyed outbox in the same transaction as each consequential change. Record references without private file URLs or sensitive contents. |

Default-deny RLS. Partner identity depends on current private membership and verified Auth subject. Read projections require the specific institution, capability and active assignment. A nationwide Medical manager uses an explicit, current Medical grant. Institution ownership, reviewer authorization and organization/sector checks belong inside the transactional write path. Preserve checks on old and new row versions and prevent direct changes to review evidence, payment status, visibility or clinical results. Prefer invoker-rights procedures with narrow grants. When issuing private document access, authenticate and authorize the exact institution filing or task and object revision, then use a short-lived opaque reference. Verify anon, unrelated roles, revoked sessions, foreign memberships, expired licenses and audit atomicity in disposable Postgres before proposing a hosted migration.

Reference [Supabase RLS guidance](https://supabase.com/docs/guides/database/postgres/row-level-security).

## Sprint 24 reservation and worker proposal

- Join using the Central Medical order ID, organization, authorized actor and current service grant. Keep candidate evaluation, score version, offer, reservation, exception, workflow audit and outbox in private tables. Store UTC deadlines and immutable decision reasons.
- Lock the order first and the capacity row second. A partial unique index enforces one active offer or assignment per order. In the same transaction, reserve capacity, create the offer, append audit and insert a unique outbox event. Scope idempotency by actor or order plus action and payload fingerprint. Lock the same rows when confirming, releasing, changing capacity or reclaiming expired reservations.
- Use independent task and offer deadlines. Give the collection task a stable order-level key and one unique payable reference. Block automatic handoff after document or clinical work has started. Revoke old assignment access as part of the transition.
- Configure default-deny RLS. Customer sees the safe milestone of their own order; verified Partner sees only their current assignment; authorized Medical Manager sees medical orders with the relevant scope. Contact projection requires a confirmed active assignment. New-assignment data rights terminate when the current assignment is revoked. Never derive authority from an ID embedded in a link or browser-supplied role.
- The [review SQL](assignment-reservation-proposal.sql) illustrates concurrency and default-deny schema privileges. It has a disposable PostgreSQL test and no hosted hooks or exposed roles. A hosted adapter still needs reviewed integration with existing auth, storage, consent/capability evidence and live worker infrastructure. [PostgreSQL row-lock documentation](https://www.postgresql.org/docs/current/explicit-locking.html)

## Sprint 25 document storage and revision proposal

- Reuse the Central order and stable collection task. Bind a private object revision to task, current offer, exact partner subject, owning organization, kind and upload receipt. Maintain one current revision per task and kind. A replacement creates a new immutable revision and preserves previous review decisions.
- Store approved reviewer scope separately from general Manager operations. Reauthorize each private object request against the current session, purpose, revision and assignment. Issue narrowly scoped, short-lived access. For prompt revocation, prefer a server redemption endpoint that rechecks authorization before streaming. A native signed storage URL can outlive an assignment until it expires unless the storage provider supports revocation. Downloads already delivered cannot be recalled.
- Commit verification, completion and idempotent audit/outbox events under a task lock. Exactly three distinct current verified revisions and valid guided provenance satisfy the task. Reserve one payable on the stable task key and enforce 0–50,000 minor units. A correction to a completed task preserves the original payable and enters adjustment review.
- Use default-deny RLS and private buckets. Keep the customer projection limited to a verified milestone. Reviewer access requires current case or approved Medical review scope. Bind audit to a case, revision and action. Record access purpose and expiry without storing tokens or original filenames in audit streams.
- Separate structural decoding, visual quality, security scanning, authenticity and identity decisions. The local decoder and quarantine rules do not provide live malware clearance or OCR-based identity assurance. Approve production scanning and optional OCR providers, exact visual criteria and consent before introducing them.
- Retention is configurable. Proposed policy requires approved maximum retention, documented disposal checks, temporary-upload cleanup, exception and legal hold. Preserve prior revisions and compensation audit during correction or reassignment. Activate deletion only after owner-approved retention and hold verification.

[Disposable PostgreSQL review SQL](document-revision-proposal.sql) exercises scoped metadata, current revision decisions and unique completion/payable constraints. An object gateway and verified Central identities still need hosted acceptance. [Supabase private Storage access control](https://supabase.com/docs/guides/storage/security/access-control)

## Sprint 26 finance proposal

[SQL proposal](payment-settlement-proposal.sql) and [disposable native PostgreSQL tests](../../tests/security/medical-finance-postgres.test.mjs).

| Protected relation | Responsibility |
|---|---|
| `price_version` and `order_terms` | Immutable accepted version bound to canonical Medical order, sector and organization |
| `purpose_grant` | Expiring subject, organization and purpose grant for own access, reporting, or a distinct financial signing role |
| `receipt_link` and `provider_event` | Validate actual Central receipt ID, status and exact amount. Uniquely bind verified event and transaction to one capture |
| `payable_link` | Point to the existing verified collection task and partner. At most 50,000 poisha per task |
| `request`, `journal_link`, `audit` | Immutable posting evidence and Maker, Checker and Poster transitions with a unique operation source |

Manual proposals retain the original evidence and do not change the amount posted. A current grant and order lock are checked before posting. Current amount, payable hold, and duplicate source are checked again inside that transaction. Refund and its corresponding bill reduction preserve the original receipt. Standalone credits reduce the remaining balance, and neither type makes estimated income an actual revenue or profit figure.

The proposal depends on authenticated Central order, receipt, payable and posting attestations. The test harness supplies those interfaces in a disposable database. RLS uses subject, organization, scope and current assignment, with column-limited read grants and controlled write entry points. Live rollout requires a Medical-compatible native writer, verified provider and financial operator bindings, DBA review and separate approval. Preserve records by disabling new entry points during rollback and retaining audit, receipt and posting references.

## Sprint 28 marketing and communication proposal

[Disposable PostgreSQL proposal](marketing-communication-proposal.sql) and [native verification](../../tests/security/medical-marketing-postgres.test.mjs).

The proposal references canonical order, inquiry, verified contact, approval, and template evidence through a server-owned source contract. It models distinct campaign streams, draft and review references, bounded budget proposals, scoped attribution, consent and opt-out, protected notification intents, attempts and monotone delivery status, and authorized complaint references. Unique event and source keys and transaction-scoped locks prevent replay and double processing. Customer and partner ownership checks are scoped separately from manager and reviewer authority. RLS defaults to deny and direct client writes do not bypass the transaction contract.

The loopback application uses isolated fixture persistence and scoped reads of Sprint 22–26 records. Any hosted adapter needs explicit source bindings, current production Auth grants, supported Official Meta and Ads configuration, a separate DBA review, and independent release approval. Retain audit and source references during rollback.

## Sprint 29 operations proposal

[Disposable PostgreSQL proposal](operations-proposal.sql) and [native tests](../../tests/security/medical-operations-postgres.test.mjs).

The proposal references a canonical verified Medical occurrence for each case. Deduplication, resolution evidence, versioned configuration proposals and alert intent are transactional. An expired or withdrawn backup scope is rejected and a bounded takeover preserves original claim history. Manager-level oversight sees ordinary cases and a critical count. Master-authorized reads carry critical detail. Complaint closure checks scope and canonical confirmation. Audit history remains protected from replacement.

The local preview uses synthetic scope and read-only financial and operational projections. Hosted wiring requires reviewed Auth bindings, a current accountable operator and legitimate canonical evidence. Workflow, audit, privacy, Finance authorization and clinical permissions require separate acceptance. No clinical migration is proposed for Sprint 27 deferral.

## Sprint 30 composition and hosted ordering

The five review proposals coexist in a disposable PostgreSQL cluster with test-only authority adapters. The hosted sequence starts with a reviewed canonical Auth subject, organization, Medical sector grant and Central order mapping. Reconcile the S24/S25 UUID-shaped assignment/task references with the S26/S28/S29 canonical text references before foreign keys or writes are enabled. Proceed with assignment and reservation, independent document gateway and review, Medical-bound Central Finance posting under its original-collector controls, Official Meta consent and Workflow approval, then Operations/Audit projection. The proposal SQL inventory and evidence appear in [release readiness](release-readiness.md).
