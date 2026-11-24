# Sprint 21 medical data and access proposal

**Decision state.** This design is for local review. Table names and access rules below are proposals. The owner requested a new [V1.0 draft](master-plan-v1.md). Its three proposed document categories await acceptance. The sector catalogue, the three required document types, the people who may issue or release a result, and when customers may see it require confirmation. Until confirmed, keep intake of real documents and result publication disabled.

## Existing boundaries

The Central source implements agency grants against `lead_routing.agency(id)` and a distinct platform Master authority. Its `app_private.s11_actor()` requires an active signed session and completed employee onboarding. Reuse it for eligible employees and apply `s11_master(actor)` for Master actions. A patient or external partner needs an independently verified identity and explicit link to a case or partner assignment. An employee-only check cannot establish either relationship. Keep existing medical payments, referrals, delivery jobs and legacy private-storage rules separate. The payment reader authorizes the Master per company. Its grant does not imply access to a clinical result.

Reviewed local definitions at `313b01a9`: [Sprint 11 access control](../../supabase/migrations/20261123190837_sprint11_access_control.sql), [Sprint 12 agency access](../../supabase/migrations/20261123193546_sprint12_master_dashboard.sql), [company medical payment reader](../../supabase/migrations/20261119022001_company_medical_payment_list.sql), [medical referral](../../src/lib/central-services/medical-referral.ts) and [existing private document authorization](../../supabase/reviewed-auth/phase03-remote-document-ownership/containment.sql). These files describe repository contracts. Hosted schema parity remains a future release check.

## Proposed private relations

Each name below refers to a relation in a new private medical schema. All case-dependent foreign keys carry the agency as well as the case ID. Keep agency keys consistent with the verified agency directory. Maintain an explicit, verified agency-to-organization mapping wherever a legacy parent uses an organization UUID. No cross-project foreign key or implied central access to agency-native records is assumed.

| Proposed relation | Keys and relationship | Integrity rule |
| --- | --- | --- |
| `sectors`, `agency_sectors` | Catalogue key and approved composite key `(agency_id, sector_id)` | Sector classifies a service within an agency. It cannot grant identity or access. Leave the catalogue empty until approved. |
| `cases` | Opaque case ID, agency, sector, internal workflow state, revision | Require a matching agency-sector pair. Preserve a unique `(agency_id, case_id)` key and immutable agency ownership. Expose only approved status fields in customer tracking. |
| `customer_case_links` | Agency and case, verified customer subject, effective and revoked times | Grant only to the verified subject of this case. A phone number, passport number, receipt, public tracking code or matching name cannot establish ownership. |
| `manager_scopes` | Agency, sector, verified employee subject, capability, active interval | Require a valid agency-sector pair and current authoritative agency scope. Reject overlapping duplicate grants and suspended or expired actors. |
| `partner_memberships`, `partner_case_assignments` | Verified subject-to-partner link and explicit partner assignment to an agency, case and permitted service | Both links must be current. Sharing a sector or partner name confers no access to other cases. Reassignment takes effect on the next request. |
| `document_types`, `case_documents` | Approved type reference, agency and case, version, opaque private object key, content validation state | Reserve **the three document types proposed in the V1.0 draft** in the design. Do not seed codes, labels, content rules or requiredness from guesses. Unique object key and case/type/version. Release only a verified upload bound to the same case. |
| `diagnostic_partners`, `partner_services` | Stable partner ID, verified organization/sector service agreement and enabled service | Selection is restricted to current verified agreements. A candidate suggestion is not a binding assignment. |
| `appointments` | Agency, case, assigned partner, partner slot, revision and confirmation state | Reference the case's assignment and reserve a confirmed slot uniquely within the partner. Rescheduling and cancellation retain an event history. |
| `complaints`, `complaint_events` | Agency, case, submitter, scoped assignee, escalation state and revisions | Limit customer visibility to their own complaint. Keep internal reviews and clinical attachments outside the customer projection. |
| `case_results` | Agency and case, revision, provenance, recorded time, verification and release states | Store the minimum clinical data separately from general tracking. Preserve corrections as new revisions. A verified release identifies the precise revision and authorized actor. An absent or superseded release stays hidden from customer output. |
| `case_events` | Agency and case, actor, time, action, revision and outcome | Append audit events in the same transaction as the protected action. Record identifiers and outcomes only. Exclude clinical values, original filenames, contact details and access URLs. |

## Proposed access matrix

Each cell gives the maximum access after the relevant relationship, active session and explicit capability are all verified. An empty permission set denies access, including for a newly assigned role.

| Actor | Case and sector | Documents | Clinical result |
| --- | --- | --- | --- |
| Customer | Own linked case, customer-visible progress | Only a type and revision explicitly released for that customer on that case. Any future upload needs an approved type and separate upload capability. | Own released revision only, after customer visibility and release authority are approved. |
| Medical manager | Authorized agency and sector, operations fields needed for the assigned duty | Type-specific read or review on scoped cases with explicit permission | Workflow status only by default. Recording, clinical verification and publication each require separately approved authority. |
| Medical partner | Minimum fields for the currently assigned case and service | Only types required by that assignment and specifically authorized | A future draft submission requires an approved professional authority on the assignment. No publication by virtue of assignment. |
| Platform Master | Verified Master oversight via a diagnostic-free summary, scoped decisions and audit | Individual private-file access requires an explicit case-level purpose and approved policy | No automatic access to clinical details or release power. An approved release policy must name the authorized actor and transition. |
| Anonymous, other customer or unassigned subject | No case existence or status disclosure | Denied | Denied |

## RLS, storage and verification

- Enable row-level security on every new relation. Revoke default table and function access from public client roles. Grant only documented entry points. Derive the subject from the current session, then verify agency, case and the actor-specific relationship in the database at request time. For narrowly scoped privileged routines, fix the search path, fully qualify objects and recheck all authorization predicates. Restricted projections separate clinical columns from list and summary responses.
- Use private storage with opaque server-generated object keys, no public listing and no production object migration. Reauthorize every file read against its case, type, version and requester. Prefer an authenticated download handler when immediate revocation is required. If signed URLs are approved later, use short expiry and document their residual validity. Reject cross-agency, unbound, incomplete or replaced files. Reserve a case-bound upload key first, validate content, then publish metadata only after verification. A failed upload stays unreadable.
- Lock the case or compare its expected revision on transitions. Make a retry with the same idempotency key return the same result, and reject conflicting payloads. Changing case state must not trigger payment changes, external messaging or a document release implicitly.
- For implementation acceptance, exercise two synthetic agencies, two sectors, two customers and two partners. Include same-agency wrong-case denial, wrong-sector manager, reassigned partner, revoked or expired membership, unpublished and superseded results, orphan files, mismatched agency keys, duplicate submissions and concurrent release attempts. Verify Master summary contains no document key or clinical result. No deployment, grant or database mutation is part of this proposal.

## Migration proposal sequence (not applied)

1. Create private tables, composite foreign keys, active-assignment constraints and the case/revision indexes in an empty isolated database. Seed no real identities, documents or medical cases.
2. Enable deny-by-default RLS before introducing any API entry points. Test customer ownership, current partner membership/assignment and agency-sector manager scope with disposable users.
3. Propose narrow read functions for nonclinical projections. An order receipt reference must be resolved by the existing Finance service under its own authority.
4. Introduce private storage, approved writes and audit/outbox transactions only after their specific review and rollback tests. To roll back access, disable feature exposure and revoke the proposed entry points. Preserve data.
