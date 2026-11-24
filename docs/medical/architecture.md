# PROBASH LINK medical sector architecture

## Sprint 21 scope

This worktree starts at `313b01a9`. The local route [`/medical`](../../src/app/medical/page.tsx) presents three fictional orders to four fixed personas. The server checks development mode, the isolated environment, an explicit medical preview switch and the exact loopback host on port 3021. A demo role selects a fixture. Production authentication and database permissions must establish an actual person's role and relationships independently. The page exposes only the order reference and status.

The requested earlier **PL Medical Master Plan V1.0** was not located in the project, available attachments, indexed local documents or connected Drive title and content searches. The owner requested a new [Medical Master Plan V1.0](master-plan-v1.md). It supplies the working proposal. Its three proposed intake documents are **Medical service request**, **Identity verification attestation** and **Consent or representative authorization**. The original plan's three names, accepted contents, retention periods and approval authority remain unverified. Keep these proposal labels in the local requirements view until policy approval.

## Boundaries and data flow

Solid arrows show the local preview. Dotted arrows show proposed Sprint 22 or later connections that require implementation and acceptance.

```mermaid
flowchart TD
    Browser["Local browser at port 3021"] --> Gate["Loopback and development checks"]
    Gate --> Views["Medical workspaces and fixed demo personas"]
    Views --> Filter["Medical-sector order filter"]
    Fixtures["Three fictional orders"] --> Filter
    Filter --> Rows["Order reference and status"]
    Identity["Verified session and active relationships"] -.-> Service["Medical case service"]
    Views -.-> Service
    Service -.-> Store["Agency-scoped cases, assignments and appointments"]
    Service -.-> Evidence["Private documents and versioned results"]
    Service -.-> Contracts["Finance, document, workflow, audit and notification contracts"]
    Contracts -.-> Existing["Existing platform services with their own authorization"]
```

| Workspace | Present in the local route | Next boundary |
| --- | --- | --- |
| Manager dashboard and order management | Reads scoped sample orders and processing status. | Derive the active medical capability, agency and sector on the server before listing cases. |
| Customer tracking and appointments | Fixed customer sees their own sample. Appointment dates are empty. | Verify the customer-to-case link. Keep booking separate from a referral or a paid receipt. |
| Diagnostic partners and smart assignment | Fixed partner sees their assigned sample. Management can review its view. | Check current partner membership and explicit assignment. Recheck on reassignment. A proposed match must pass the same controls as a manual assignment. |
| Document requirements and verification | The draft types are displayed. Upload and verification are unavailable. | Validate content, private storage ownership and the case/document revision. Separate permission to verify a document from permission to read a clinical result. |
| Medical processing, results, complaints and escalation | Processing status is synthetic. Complaints have an empty state. | Separate internal findings from the released customer result. Link complaints and escalation recipients to authorized cases and audit subsequent transitions. |

The [local access model](../../src/lib/medical/foundation.ts) selects Master, manager, partner and customer sample visibility. [Interface definitions](../../src/lib/medical/integrations.ts) specify read-only reference lookups and carry order, organization and sector. The [private-schema proposal](schema-proposal.md) covers composite ownership, relationships, revocation, document versions and result release. Before a repository takes an order reference, it must reload case ownership and verify the actor's current capabilities. A client-supplied organization, role, partner name or order identifier can never establish permission.

## Existing implementation and integration points

| Area | Source reviewed | Intended use |
| --- | --- | --- |
| Employee identity and agency grants | [Access control](../../src/lib/access-control/server.ts), [Sprint 11 SQL](../../supabase/migrations/20261123190837_sprint11_access_control.sql) | Resolve employee identity and permissions from the existing authority. Establish separate verified relationships for patients and diagnostic partners. |
| Passport intake and referrals | [Medical entry](../../src/lib/passport-reader/medical-entry.ts), [office referral](../../src/lib/central-services/medical-referral.ts) | Reuse scoped references if approved. Office referral, registration and medical result each have different meanings. Preserve previous records when introducing a case. |
| Finance | [Medical payment route](../../src/app/api/medical-payments/route.ts), [Master company list](../../src/lib/medical-payments/master-list.ts) | Return authorized receipt references for a verified case. Existing amounts, approvals and ledger entries remain under their original service. A payment cannot establish patient identity. |
| Documents and diagnostic centers | [Private document service](../../src/lib/documents/legacy-server.ts), [assigned centers](../../src/lib/medical-payments/assigned-center.ts), [existing representative handler](../../src/app/api/medical-representative/route.ts) | Retain scoped private retrieval and historical center assignments. A new customer or partner needs a medical case grant. Existing representative or payment access cannot supply it. |
| Workflow and audit | [Approval service](../../src/lib/workflow-center/server.ts), [audit service](../../src/lib/audit-center/server.ts) | Associate approved reference IDs with a case. Future writes need a revision or idempotency key and a matching audit outcome. Limit logs to identifiers, action and outcome. |
| Status checks and results | [Company-scoped check service](../../src/lib/medical-reports/server.ts), [device protocol](../../src/lib/medical-reports/device-protocol.ts), [validation](../../src/lib/medical-reports/validation.ts) | Preserve company and source provenance on any future result intake. A browser lookup, saved result, verifier decision and customer release are distinct events. |
| Notifications | [Receipt delivery](../../src/lib/medical-payments/receipt-delivery.ts), [slip delivery](../../src/lib/medical-payments/slip-delivery.ts), [group routing](../../src/lib/medical-payments/group-routing.ts) | Read a case-authorized delivery reference when available. A clinical or customer workflow requires explicit recipient and disclosure rules before enabling dispatch. |

## Local HTTP 431 investigation

On 25 November 2026 the listener on `localhost:3000` belonged to the primary checkout at `/Users/miraj/probashlink`. A fresh anonymous GET of `/admin?view=companies&scope=all` returned HTTP **307**. The reported HTTP 431 was not reproduced on that ordinary request. No browser cookies, session contents, live records or credentials were inspected or cleared.

The locally installed Node 24.12.0 reports a default HTTP parser limit of 16,384 bytes. The [development launcher](../../scripts/development/start.mjs) starts Next.js at port 3000. Its read-only [API relay](../../scripts/development/relay.mjs) is a separate listener at port 54328 with a 24,576-byte header limit. Those values do not identify which listener produced an earlier browser response or which header contributed. If 431 recurs during normal use, record the request host, path, status, time and responding layer, and compare header sizes in aggregate without copying values. Preserve both the existing browser session and server limits. A distinct port on the same hostname does not isolate browser cookies.

## Sprint 22 readiness

- **Ready for local synthetic development** — view navigation, fixture visibility, read-only integration signatures and draft schema review. Run the [medical foundation tests](../../tests/security/medical-foundation.test.mjs) to verify host restrictions and the role/organization/case boundaries.
- **Resolve before real intake** — approve the new plan's document rules, authoritative sector/organization mapping, the customer verification process and partner assignment authority. Confirm which clinical role may verify, correct and release each result, its audience and retention.
- **Verify before enabling persistence** — use disposable fixtures for cross-agency access, unrelated customers, unassigned and reassigned partners, suspended users, expired grants and unreleased results. Check duplicate bookings, stale updates and repeated notifications. Verify the existing Finance and document services enforce their own authorization for every returned reference.
- **Release gate** — reconcile the latest shared source, prepare a separately reviewed migration and private-storage policy if needed, then obtain the applicable authorization before production use. The Sprint 21 prototype contains no live clinical-data adapter.
