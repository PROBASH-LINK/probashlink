# PROBASH LINK medical sector architecture

## Platform and release boundary

The [Medical Master Plan V1.0](master-plan-v1.md) defines a hybrid on-demand medical service within the existing PROBASH LINK website. One Central Management Dashboard records and manages the work. Routine communications go through the single Official Meta WhatsApp Business API. Each sector has independent permissions. One accountable Medical Sector Manager coordinates nationwide medical operations. The existing seven platform roles and five dashboard types stay in use. Customers and approved partners receive case-specific relationships through the existing identity system.

The [medical page](../../src/app/medical/page.tsx) is a module of the existing Next.js app. Its Central dashboard link returns to the ordinary protected dashboard. The local demo uses fixed personas and artificial order and document references. The primary development URL is `http://localhost:3000/medical`; the isolated medical worktree uses `http://127.0.0.1:3021/medical`. The [server feature gate](../../src/lib/medical/foundation.ts) controls both. Switching the demo persona selects synthetic fixtures and confers no signed-in authority.

## Order and document flow

Solid arrows show the local foundation. Dotted arrows show service integrations or persistence intended for later sprints.

```mermaid
flowchart TD
    Browser["PROBASH LINK medical module"] --> Gate["Server checks environment, host and medical scope"]
    Gate --> Manager["Nationwide medical operations"]
    Gate --> Customer["Customer-owned orders"]
    Gate --> Partner["Approved partner's assigned task"]
    Partner --> Confirm["Confirm order"]
    Confirm --> Docs["Passport scan, passport-size photo and guided camera photo"]
    Docs --> Check["Verify each current document revision"]
    Check --> Complete["Automatically complete document collection"]
    Complete -.-> Payable["Central Finance: one eligible payable per task"]
    Manager -.-> Assignment["Geographic assignment and deadline workflow"]
    Assignment -.-> Partner
    Institution["Authorized clinical institution"] -.-> Clinical["Verify and separately publish a clinical result"]
    Clinical -.-> Customer
    Payable -.-> Notify["Official WhatsApp payment-status notification"]
```

The partner has three task actions. **Confirm Order** accepts the assignment and starts the configured deadline. **Upload three mandatory documents** collects **Passport Scan Copy**, **Passport-size Photo** and **Guided Camera Photo**. Direct camera capture and gallery upload use the same guided pose and independent review. **View Task Status** shows the verification state and what remains. The [partner demo](../../src/app/medical/PartnerTask.tsx) handles synthetic samples entirely in memory. Each accepted sample models a separate successful verifier response. The partner cannot choose a real file, take a real photo, approve a document or manually complete this task in the demo.

The [collection rule](../../src/lib/medical/task.ts) determines completion from the confirmed task and the three verified current document revisions. A missing, rejected, outdated or wrongly bound document keeps the task pending. Identity checks and consent are supporting controls where applicable. Document collection completion, medical service completion and clinical fitness are independent. No clinical result appears in the synthetic preview.

## Who may see or act

| Authority | Scope and boundary |
| --- | --- |
| Platform | The Master may manage authorized operational records and permissions across the platform. Sensitive clinical data needs an authorized purpose and a separately scoped grant. |
| Sector | One verified Medical Sector Manager can manage nationwide medical orders, partner assignments, complaints and escalation. A single recruiting agency cannot limit that sector grant by default. Other sectors, Finance transactions, clinical verification and publication require their own grants. |
| Agency | Recruiting-agency membership governs agency-owned resources independently. Resolving a medical order must preserve its originating agency and verified customer. A sector-wide medical view confers no general agency record access. |
| Assigned order | An approved diagnostic partner must have an active assignment to that order and task. Necessary contact fields may be exposed only during that authorization. Revocation or reassignment must end contact and private-document access. |
| Customer ownership | Link the authenticated subject to its own order. Apply explicit document or result release policy on that case. Knowledge of a phone, name, passport, receipt or reference cannot establish a link. |
| Clinical authority | The result originates with an authorized medical institution or clinical provider. Verifying a result, publishing a reviewed revision and releasing it to the customer are separate checks. Operational updates and document verification need distinct permissions. Each decision is auditable. |

The [server-side foundation](../../src/lib/medical/foundation.ts) and [private schema proposal](schema-proposal.md) describe distinct authority dimensions. A future API must resolve the actor, case, assignment, current grant and revision from trusted data. Proposed RLS and private-storage policies must enforce those same relationships when an API call or a previously issued reference is retried. Private objects use opaque references and short-lived authorized access. Avoid health contents, original filenames, contact information and signed URLs in logs.

## Existing systems and integration contracts

| Area | Existing source and intended connection |
| --- | --- |
| Authentication and dashboard | Reuse [access control](../../src/lib/access-control/server.ts), [Sprint 11 authorization](../../supabase/migrations/20261123190837_sprint11_access_control.sql) and [Central dashboard](../../src/app/admin/page.tsx). Keep signed roles separate from selectable local demo personas. |
| Orders, appointments and referrals | Reuse verified [medical-entry references](../../src/lib/passport-reader/medical-entry.ts), [office referrals](../../src/lib/central-services/medical-referral.ts) and [assigned centers](../../src/lib/medical-payments/assigned-center.ts). Keep the same medical order ID through booking, Pay Now and Pay Later. A payment or referral alone cannot establish a booking, released result or patient identity. |
| Central Finance and Money Receipts | [Medical payment handler](../../src/app/api/medical-payments/route.ts), [Master company reader](../../src/lib/medical-payments/master-list.ts) and [company Finance route](../../src/app/api/master/company-finance/route.ts) keep existing finance permissions. Identify the medical sector, order and collection task separately on its financial references. |
| Private documents | Reuse [private document service](../../src/lib/documents/legacy-server.ts). The [representative handler](../../src/app/api/medical-representative/route.ts) illustrates scoped retrieval and revalidation. Existing representative, agency or payment permissions do not create the new patient's or partner's case grant. |
| Clinical evidence | The [company check service](../../src/lib/medical-reports/server.ts), [device protocol](../../src/lib/medical-reports/device-protocol.ts) and [lookup validation](../../src/lib/medical-reports/validation.ts) have distinct source and company checks. Preserve those when recording evidence. A lookup or an operational status cannot publish a clinical result. |
| Workflow, complaints and audit | The [Workflow and Approval Center](../../src/lib/workflow-center/server.ts) and [Audit Center](../../src/lib/audit-center/server.ts) own assigned tasks and audit references. Later writes should version decisions and deduplicate retries. Escalation records the deadline, manager response and, for critical exceptions, the owner alert. |
| Messaging and notifications | Reuse the [official WhatsApp channel](../../supabase/functions/official-meta-inbox/send.ts) and [existing delivery integration](../../src/lib/medical-payments/receipt-delivery.ts). Route routine notices through that one official channel. Keep event references and delivery outcomes on the central record. |

The [integration contracts](../../src/lib/medical/integrations.ts) describe the boundary with those systems. No production adapter, message dispatch, financial transaction, medical result or file upload is required for the Sprint 21 demo.

## Assignment, fee and future automation

- **Geographic assignment, Sprint 24.** Search in this order: local area or upazila → same district → neighboring districts → other districts of the same division → neighboring divisions → nationwide eligible partners. At each stage evaluate eligibility, availability and service feasibility. If the sole eligible and available partner in the country can deliver, assign that partner. If none is feasible, leave the order pending for the manager. Confirmation starts the configured deadline and later workflows can issue a reminder, reassign or escalate.
- **Document fee, Sprint 26.** A verified collection task can create one payable, for a maximum total of BDT 500 (50,000 poisha), under its existing medical order. Incomplete or rejected uploads keep settlement pending. A database uniqueness constraint on the eligible task, an idempotent creation transaction and an audit trail must protect against duplicate payables during retries or concurrent verification. Payment-status notifications use the official WhatsApp channel. Sample collection and transport require separate service agreements. The local rule verifies eligibility without executing a payment.
- **Marketing and service operations.** Continuous customer acquisition is the priority. Recruit diagnostic partners in response to demand using a three-step application. Later sprints can add AI-assisted support, automated notifications, complaint resolution deadlines and escalation to the manager. Notify the owner for critical exceptions and seek customer confirmation before closing complaints where appropriate.

## Local HTTP 431 and Sprint 22 readiness

The earlier primary preview reported HTTP 431 in the usual browser profile. A clean request to the primary dashboard returned an ordinary sign-in redirect. The local Node 24.12.0 process reports a default parser limit of 16,384 bytes. The [development launcher](../../scripts/development/start.mjs) runs Next.js on port 3000; the [read-only API relay](../../scripts/development/relay.mjs) on port 54328 configures its separate 24,576-byte limit. These observations cannot establish the header or listener responsible for a prior browser request. Preserve existing sessions. Diagnose a recurrence by comparing route, response layer and aggregate header sizes without exporting values. Cookies can be shared across ports on the same hostname.

Before Sprint 22, use the [Sprint 21 handoff](sprint-21.md) to confirm the tested primary commit, working primary preview, protected existing routes and the actual Master-session evidence. The foundation and proposal support the next local sprint. Real intake, persistent RLS, private-file issuance, eligibility-based assignment, finance posting and WhatsApp delivery each require implementation and their own acceptance. Match all future releases to the current shared source and retain separate release authorization.

## Sprint 22 customer journey

The Bengali customer page lives at `/medical/customer` in the same application. It presents one guided application, the customer's order history and a support entry. A synthetic order never requires passport upload. The customer chooses center service or sees the availability limit on home service before accepting a quote. Changing the payment choice preserves the order reference and captured quote.

```mermaid
flowchart LR
    Customer[Customer portal] --> Gate[Local feature and session checks]
    Gate --> Order[Owner-scoped order transaction]
    Order --> Quote[Versioned BDT quote]
    Order --> History[Payment, assignment and service states]
    Order --> Help[Order-linked support history]
    Order --> Outbox[Local notice and audit references]
    Outbox -. future delivery .-> Official[Official Meta channel]
    Finance[Central Finance verified evidence] -. future adapter .-> History
```

The API accepts its session identity from a server-checked local cookie. A phone, order ID or submitted role never grants access. Client input cannot select the owning organization or mark a payment or clinical result verified. The fixture endpoint is the only new POST allowed by the primary local read-only proxy. Its disposable store has no route to hosted business data. Real sign-in and RLS bindings remain prerequisites to customer onboarding.

Each local notice refers to a committed source event and order. Use the same key for retries. Before any future delivery the existing messaging worker must verify the current recipient, consent, approved template, source transition and reminder policy. An authorized result notice must point to authenticated portal navigation without including clinical content or a bearer URL. Provider delivery needs authenticated receipt evidence bound to its message ID. The local portal never dispatches a message. Full service escalation, resolution deadlines, AI support and critical alerts remain with the central support workflow.

## Sprint 23 onboarding and registry

```mermaid
flowchart LR
    A[Partner application] --> E[Institution details, sample evidence and terms]
    E --> Q[Medical verification queue]
    Q --> V[Identity and license evidence]
    V --> P[Separate operating approval]
    P --> R[Registry and service coverage]
    R --> C[Capability, expiry, availability and capacity checks]
    C -. Sprint 24 .-> S[Six-stage assignment search]
    Q --> O[Audit and local Official Meta events]
    C --> T[Existing assigned task contract]
```

The application, Partner dashboard and Manager queue run on the primary application's opt-in local fixture routes. The existing customer preview and clinical permission model remain separate. The Manager preview requires a local one-use invitation. Partner sessions project only their own records. Production identity, private-object submission and license verification require their existing central adapters and applicable authority.

The onboarding list supports 64 known district entries, reusing the agency registration catalogue cross-checked against the [Bangladesh National Portal](https://bangladesh.gov.bd/views/district-list/). The [official upazila list](https://bangladesh.gov.bd/views/upazila-list/Upazilla-List/) supplies the selectable district-to-upazila relationships. Local-area descriptions do not establish operational coverage. The coverage view follows active service capabilities and availability. The complete six-stage search remains a Sprint 24 contract. Recruitment recommendations depend on verified demand and capacity. Quality metrics with insufficient evidence show unknown. Neither proposal runs ads, sends messages or changes a Partner status by itself.

## Sprint 24 routing

```mermaid
flowchart LR
  Order[Customer order with verified owner] --> Gate[Eligibility and service rules]
  Registry[Approved partners, capability and capacity] --> Search
  Gate --> Search[Six geographic stages and ranked candidates]
  Search --> Offer[Atomic reservation and expiring offer]
  Offer --> Reply[Partner reauthorization and confirmation]
  Reply --> Task[Separate collection task deadline]
  Offer --> Retry[Decline or timeout releases slot]
  Retry --> Search
  Retry --> Exception[Manager exception or safe handoff review]
  Search --> Exception
  Task --> Tracking[Customer milestone only]
  Offer --> Events[Audit and local Official Meta event]
  Exception --> Events
```

The opt-in local Next server runs the assignment worker. Browser requests create or read owner-scoped records and authorized Manager operations reconcile immediate changes. An assignment link is a locator. The server verifies the current session, present assignment and its deadline before showing the available action. An offer exposes only necessary routing metadata. The customer view receives a milestone without Partner contact, internal ranking or retry history.

The routing graph is generated from BBS and OCHA ROAP district polygons published in geoBoundaries release `9469f09`, boundary `BGD-ADM2-16705992` under CC BY 3.0 IGO. Full boundary input SHA-256 `54379ccc77f6f59dab3569ecc5f9b3850dbed2d65a5f43a034bdf92179f5621b`. Canonical district-name aliases are matched against the national catalogue. A shared line longer than 0.00001 coordinate degrees establishes district adjacency. A shared district border establishes the parent division relation. This yields 150 district pairs and 14 division pairs and carries no road or travel guarantee. [geoBoundaries data and attribution](https://www.geoboundaries.org/api/current/gbOpen/BGD/ADM2/)

## Sprint 25 document collection

```mermaid
flowchart LR
  Assigned[Confirmed partner and current assignment] --> Slots[Three document slots]
  Slots --> Upload[Bounded upload and content decoding]
  Slots --> Camera[Guided photo: camera or gallery]
  Camera --> Upload
  Upload --> Revision[Private immutable object revision]
  Revision --> Queue[Purpose-limited reviewer queue]
  Queue --> Correction[Reject or request only the affected slot]
  Correction --> Upload
  Queue --> Verify[Explicit exact-revision decision]
  Verify --> Complete[Three current verified revisions]
  Complete --> Payable[Single local payable eligibility and audit]
  Complete --> Progress[Customer milestone only]
  Verify --> Outbox[Official Meta event references]
```

The local document gateway uses allowlisted endpoints, assignment-bound scope and a separately issued reviewer grant. Its short-lived object handle is single-use. The gateway rechecks the session, current revision and authorization at redemption. Uploaded originals are private within the disposable workspace store. Quarantine and deterministic checks support reviewer triage. Raw file names, signed access handles, file bodies and client secrets stay outside routine audit events.

The Guided Photo screen uses an original fictional ImageGen illustration based on the pose and grouping in the supplied visual reference. Sprint 26 accepts direct camera capture and gallery images in the same guided slot. Both use the approved illustrated pose. The direct camera ticket binds the authorized order, revision and expiry. Gallery files have separate server-recorded provenance. Both require independent review of the current revision. No camera metadata establishes liveness, identity or document authenticity. Local camera testing uses a simulated Chromium video device and artificial frames.

## Sprint 26 payment and settlement

```mermaid
flowchart LR
  C[Customer portal] --> O[Existing Medical order and price snapshot]
  O --> I[Server-bound BDT payment intent]
  I --> V[Loopback sandbox signature and evidence verification]
  V --> F[Central Finance receipt boundary]
  D[Existing verified document task] --> P[Existing collection payable]
  P --> W[Maker proposal, Checker approval, independent posting]
  W --> F
  F --> A[Scoped statements and append-only audit]
  F --> N[Official Meta outbox contract]
```

The opt-in local launcher and the finance endpoint both enforce the loopback fixture boundary. Existing customer and partner parent sessions authorize scoped finance sessions. A separate local finance grant is needed for reporting or any signing role. Posting uses a distinct actor and checks current signed scopes for the maker and checker. The customer projection uses its own subject and organization. The partner projection contains the payable for its current eligible assignment. Medical Manager and Master reporting are separately granted. The disposable PostgreSQL proposal adds explicit organization and purpose bindings.

Central Finance retains the receipt and posting boundary. The existing `verified_receipts` local registry issues the reference once, the funds projection joins the captured evidence, and an attached SQLite rollback-journal transaction commits both databases. The existing task store owns collection payables and correction holds. The local audit and outbox carry opaque event and source references. The Postgres proposal links to the native receipt and journal rather than copying them.

The legacy Central writer `s18_post_receipt → s15_staff_receipt_create → app_receipt_accounts_create` requires a recruiting passport and a native cash account. A reviewed Medical-order source binding and transaction adapter are required for hosted integration. The local issuer, sandbox callback and notification outbox carry no real payment, posting or message. [Sprint 26 handoff](sprint-26.md)

## Sprint 28 marketing and communication

```mermaid
flowchart LR
  A["Existing Marketing Dashboard · Medical"] --> D["Customer and partner drafts"]
  D --> R["Independent review and audit"]
  A --> L["Qualified lead and approved campaign reference"]
  O["Customer Order · Assignment · Partner · Finance"] --> S["Scoped evidence and district signals"]
  S --> L
  S --> G["Recruit, pause and conversion reports"]
  M["Official Meta envelope contract"] --> V["Signed, scoped fixture ingress"]
  V --> C["Intent and consent"]
  C --> P["Authenticated customer or partner portal"]
  C --> Q["Deduplicated simulated delivery queue"]
  C --> H["Authorized complaint assignment and escalation"]
  O --> Q
```

The Medical workspace uses the existing Marketing Dashboard route, styles and navigation with a purpose-bound local fixture session. Finance and hosted access retain their own authorities. Current Medical order, assignment and finance evidence supplies narrowly scoped projections. Lead rows hold opaque contact and campaign references. A verified link to the existing order supplies conversion evidence. Campaign approval is an audited draft transition. Ad reports need their own attributed evidence before cost and performance metrics appear.

The current Official Meta webhook and staff channel remain the provider boundary. The loopback simulator uses the existing raw-body HMAC helper and delivery-state rules, separate fixture provenance, a durable event key, per-recipient consent, bounded retries, frequency checks and human escalation. Only exact same-organization source events enter the local queue. Entries without bound recipients or current consent stay held. Clinical processing and result notices remain interface-only. [Sprint 28 handoff](sprint-28.md)

## Sprint 29 Medical operations and executive oversight

```mermaid
flowchart LR
  O["Order · Assignment · Document · Finance · Marketing · Complaint"] --> R["Scope-checked source projections"]
  R --> M["Medical Manager in the existing application"]
  R --> X["Medical view of Master Dashboard"]
  R --> E["Deduplicated operations exceptions"]
  E --> L1["Routine evidence or simulated retry"]
  E --> L2["Assigned Manager review"]
  E --> L3["Master-only critical details and Owner alert contract"]
  L2 --> V["Current source resolution or customer confirmation"]
  L3 --> V
  V --> A["Append-only audit evidence"]
  D["Time-bounded backup · narrow work or exception scope"] --> L2
```

The primary Manager uses one active, stable fixture principal per local checkout. A distinct Master fixture can nominate a registered backup for an expiring work or exceptions grant. Backups do not receive executive financial projections or a general Manager grant. The API rechecks scope for reads and mutations. A former backup's inactive claim can be claimed by the primary Manager with audit evidence. Hosted identity, sector grants and effective delegation approval are separate rollout dependencies.

Evidence reads use existing customer, assignment, document, Finance and communication references. Report fields disclose source and denominator, and missing inputs remain unavailable. The action centre takes users to existing authorization boundaries for partner review, corrections, reassignment, payment and complaint lifecycle. The exception queue does not independently update those canonical records. A restricted local worker simulator demonstrates pause, failure, retry and notification contracts. The original workers and official provider paths remain under their own authorization. [Sprint 29 handoff](sprint-29.md)

## Sprint 30 integrated application decision

One Probash Link application presents the Customer, Partner, Medical Manager and Master audiences. The scoped local preview joins verified fixture references through order, assignment, document, Finance, marketing and operations, and exercises the existing Workflow, Audit and Official Meta contracts. The recruiting dashboards keep their original authorities. Hosted adapters must supply canonical identity and source evidence independently. The local SQLite fixtures and the five PostgreSQL review schemas do not become production records. See [release readiness](release-readiness.md) and [rollback](rollback-plan.md).
