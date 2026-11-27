# Gate B migration manifest · 25 November 2026

## Phase 2 · Local integration candidate

**Hosted activation is on hold.** A single transaction assembles the following sources in order. The old five-file audit further below records a different candidate. A new release must verify the generated transaction digest, not apply that old sequence.

| Order | Constituent | Change and privilege boundary | SHA-256 |
|---|---|---|---|
| 1 | [gate-b-authority.sql](gate-b-authority.sql) | Seven private RLS tables, tenant keys, verified live actor, immutable order binding, current assignment, Master/staff checks and one caller-scoped public projection. | `3fb4d56654675a339f492481da645a5c1393bbf244f89a07b4412f7d3094d120` |
| 2 | [document-revision-proposal.sql](document-revision-proposal.sql) | Accepted five-table review/task/payable model and invoker-only revision helper. No client schema usage or worker grant. | `da3d5af0f0cc05b78b324218c82dbcd5babd0da2583b1181b8575e42c30d0ec1` |
| 3 | [gate-b-storage.sql](gate-b-storage.sql) | Isolated 6 MiB private bucket, restrictive object policy, captures, revisions, expiring tickets and audit. Narrow scanner function allocated to service_role, guarded user functions to authenticated. | `eb8f8affd348a8b6198fcfc167949f5c489c32a59faf4af930b01f46ecda922d` |
| 4 | [gate-b-finance-source.sql](gate-b-finance-source.sql) | Server-owned projection of bound orders, independently accepted documents, payment evidence and a screened-payable source. One NOLOGIN NOINHERIT NOBYPASSRLS evidence role. No application role receives membership from this package. Verify creator administration separately under the hosted operator. | `ece3bba5a2e232ac0f81e1be4bbbb30f130800caec86ec6d79f90f335fa76891` |
| 5 | [payment-settlement-proposal.sql](payment-settlement-proposal.sql) | Nine immutable/transactional Finance review tables and workflow functions. Final source replaces the historical visibility, permission and posting contracts before commit. | `beb28ad8f6efa017bc039cfe11ae8933887f792938da4f04a834c448e620a1aa` |
| 6 | [gate-b-finance-writer.sql](gate-b-finance-writer.sql) | Native Medical intent, account-checked capture, correction/expense/refund/settlement references, capped document payable, journal/receipt compatibility and final grants. | `6636bd2288cbe6bbb6918270e510322d3a494c2baab918ea96df9a4c540a31e7` |

**Assembled SHA-256:** `566dbd251baaefe5b13be09310b4ced82240f3f69c1fc2603f1c4614237a2529`

Run the source-controlled verification with the native test binary/client variables set to the local PostgreSQL installation. `node --test tests/security/medical-gate-b-authority.test.mjs tests/security/medical-gate-b-package.test.mjs` must report zero skipped. The package test establishes a Central-compatible synthetic catalog with the two production report definitions, mirrors observed public default privileges, and takes a competing write lock on the native receipts table. A 55P03 abort must leave no Medical schemas, worker or bucket. After releasing that lock it replays the exact transaction, compares historical receipt fields, validates the new column is null for old records, checks RLS and direct/column write grants and inspects definer search paths. Native 17.11 rehearsal observed 31/31 RLS tables across five private schemas (7 authority, 5 document review, 4 Storage, 6 Finance source, 9 Finance review), 60 indexes and 25 Medical definer routines with fixed search paths. The timed uncontended DDL completed in 41 ms on the disposable catalog. One historical synthetic native receipt retained its legacy field values; the Medical intent field remained null. The exact original and adapted hashes of the two pre-existing definer reports are checked in the writer. A signature or body change blocks that install or future captures. Original data volumes, unrelated report dependencies, external infrastructure and hosted role behavior require separate execution evidence.

Post-install metadata checks for the Phase 2 candidate (for use by the named operator in a later authorized environment):

```sql
WITH expected(name) AS (VALUES ('medical_authority'),('medical_documents_review'),
 ('medical_storage'),('medical_finance_source'),('medical_finance_review'))
SELECT e.name,count(c.oid) AS tables,count(c.oid) FILTER(WHERE c.relrowsecurity) AS rls
FROM expected e LEFT JOIN pg_namespace n ON n.nspname=e.name
LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relkind='r' GROUP BY e.name ORDER BY e.name;

SELECT rolname,rolcanlogin,rolinherit,rolsuper,rolbypassrls,
 (SELECT count(*) FROM pg_auth_members a WHERE a.roleid=r.oid) AS memberships
FROM pg_roles r WHERE rolname='medical_finance_evidence';

SELECT id,public,file_size_limit,allowed_mime_types
FROM storage.buckets WHERE id='medical-collection-private';

SELECT schemaname,tablename,policyname,permissive FROM pg_policies
WHERE (schemaname,policyname) IN (('storage','medical_collection_private_guard'),
 ('public','medical_receipt_isolation'));

SELECT pg_get_triggerdef(oid) FROM pg_trigger WHERE tgrelid='public.money_receipts'::regclass
 AND tgname IN ('map_receipt_workspace','protect_medical_receipt');
SELECT conname,convalidated,pg_get_constraintdef(oid) FROM pg_constraint
 WHERE conrelid='receipt_accounts_private.journal'::regclass AND conname='journal_kind_check';
```

### Authority and data boundaries

The operational sequence replaces the missing fixture authorities with an empty, private Medical registry backed by Central auth.users/sessions, customer_private.accounts, central_services_private.orders/company_config and the existing S11 staff and Master authorities. Runtime authorization keys by company plus canonical order UUID and current cycle. The five configured company labels match lead_routing.agency.id exactly. New tenant UUIDs distinguish the five Medical accounting scopes; they never substitute for the native ledger organization. Customer/order, enrolled institution, institution member, active assignment, one accountable manager and company-specific staff-purpose grants require independent enrollment evidence. The install seeds company keys only. All role grants and person bindings start empty. A registry owner must validate opaque evidence references against the underlying independent source before enrollment. No UI or role permits a user to self-enroll.

The integration package omits assignment-reservation-proposal.sql, marketing-communication-proposal.sql and operations-proposal.sql. The new current assignment table and institution-bound authorization replace the fixture assignment as the access authority. Capacity matching/reservation remains offline. The existing Marketing/Operations review schemas remain offline behaviors with standalone accepted evidence. No medical_marketing_source, medical_ops_source, medical_marketing_fixture_worker or medical_ops_fixture_worker is required or granted. Preparing real event routing and scoping functional notifications does not authorize copying synthetic operator, template, complaint or incident evidence. The retained legacy document table supplies business-review provenance, with the Storage adapter enforcing the private object boundary. Finance consumes canonical company/order authority and verified payment evidence.

The bundle is generated locally by scripts/medical/gate-b-package.mjs. Give it a new output path; it never connects to a database. It preserves source bytes except outer transaction wrappers and sets an explicit search path between files. The full package commits once so intermediate Finance grants are never visible in another transaction. The files are not independent release steps. Confirm the exact bundle SHA against the reviewed candidate before any future execution.

### Locks, operator and recovery

The DDL operator needs authority over the new schemas/functions, CREATE ROLE for the single NOLOGIN Finance evidence role, REFERENCES on existing key targets, Storage bucket and policy permissions, and ownership/ALTER on the native receipt/journal objects. No application account should receive these powers. New FKs can temporarily block writes on referenced auth/users, customer/accounts, central orders, company catalogs and receipts. The final writer also adds a nullable native receipt intent column, restricts Medical row access, guards two native reports (app_alislah_daily_operations and master_company_finance_receipts), scopes the original receipt trigger and expands journal_kind_check. ALTER on native receipt and journal tables takes ACCESS EXCLUSIVE locks. The replacement journal CHECK is NOT VALID: it enforces new writes without scanning the historical ledger. A later controlled VALIDATE CONSTRAINT pass needs explicit scheduling, write-load monitoring and its own acceptance. The legacy reader side excludes Medical receipts from passport-backed recruiting aggregates; authorized Medical projections use their own view of the same native receipts and journal. The 2-second lock timeout and 30-second statement timeout bound waits and execution per statement. In the single transaction locks persist through commit. Measure full bundle time under a representative workload; do not predict production latency from an empty-cluster test. Fence Medical writers and coordinate a low-traffic window with the native receipt operator. Preserve original signed function definitions, indexes, constraints, ACLs, PITR coverage and a separately recoverable private object store. Abort on a changed schema checksum, unexpected grant or existing name collision.

If the SQL fails before commit, roll back the transaction and verify zero new schemas/buckets/roles and unchanged native receipt rows. If an already-committed candidate needs to be paused, disable Medical ingress, captures, scan/fulfillment and dispatch, retain receipts, payment references, document metadata, private objects and audit history, then remove new access via a separately reviewed forward change. Do not restore the historical journal domain while stored Medical entries rely on it. Rehearse recovery against a disposable backup copy. Historical full restoration remains owner-waived and unverified.

## Historical Gate B / Phase 1 review evidence

**Disposition: BLOCKED for hosted execution.** The byte-identified files below are the accepted review proposals. The combined sequence installs on disposable PostgreSQL when the fixture contracts are present. Central lacks all three authority-source schemas and all three proposal worker/evidence roles. Creating empty substitutes on Central would assign trust to synthetic contracts. A hosted candidate needs separately reviewed canonical adapters, least-privilege grants and fresh checksums before the operator can run it.

Accepted source `91aef5d7d1b06c2a4e786fd1f4afe9b5548324b8`, tree `16df3531f39c9c1ec203b2f1306e48abd9f80d22`; tested application `640da28515246a817366fe9b5e4aadf408623398`. Paths are relative to this document. Each working file was compared byte-for-byte with the accepted Git blob before execution.

| Order | SQL file | SHA-256 | Installed tables / RLS tables / SELECT policies / indexes including constraint indexes | Observed local DDL |
|---|---|---|---|---|
| 1 | [assignment-reservation-proposal.sql](assignment-reservation-proposal.sql) | `290b9b4c1ce6a69759557a32dbf34d8eb7a3d2a567dd5ba8648514fc8156a8bc` | 5 / 5 / 0 / 7 | 4 ms |
| 2 | [document-revision-proposal.sql](document-revision-proposal.sql) | `da3d5af0f0cc05b78b324218c82dbcd5babd0da2583b1181b8575e42c30d0ec1` | 5 / 5 / 3 / 7 | 5 ms |
| 3 | [payment-settlement-proposal.sql](payment-settlement-proposal.sql) | `beb28ad8f6efa017bc039cfe11ae8933887f792938da4f04a834c448e620a1aa` | 9 / 9 / 3 / 17 | 11 ms |
| 4 | [marketing-communication-proposal.sql](marketing-communication-proposal.sql) | `782a9cad2ad2164d40f3d6c437a8c83a6d1b668e05bb91dd32952361704af047` | 8 / 8 / 5 / 17 | 10 ms |
| 5 | [operations-proposal.sql](operations-proposal.sql) | `3a732b332a3ab790cc2b74cd6c26fced777b3305062606d27dc80199a923afd6` | 6 / 6 / 5 / 13 | 10 ms |

## Central catalog · VERIFIED HOSTED READ-ONLY

The project API identified `qxuxaymcsrjpzjserwzd` as **PROBASH LINK Central**, ACTIVE_HEALTHY, ap-southeast-1. Metadata queries returned PostgreSQL 17.12, 273 migration records through `20261124191914`, and 58 schemas excluding names beginning pg_, including information_schema. Relevant table counts include public 58, app_private 46, auth 27, storage 10, lead_routing 79, central_services_private 11, medical_payments_private 21 and finance_workspace_private 2. Separate agency and private schemas include ayman, mahmuda, srp and thawabet. Existing medical_entry_private, medical_payments_private, medical_check_private and medical_center_rotation_private describe existing operations. Their names confer no Medical marketplace authority.

All 58 public tables have RLS enabled, with 139 public policies. Schema-name equality checks found zero matches for the five proposal schemas and medical_finance_source, medical_marketing_source, medical_ops_source. Role checks found zero matches for medical_finance_evidence, medical_marketing_fixture_worker, medical_ops_fixture_worker. anon, authenticated and authenticator have no BYPASSRLS; postgres and service_role have BYPASSRLS. No direct anon/authenticated SELECT on auth.users, auth.sessions, lead_routing.marketplace_inquiry/marketplace_consent or app_private.s18_tasks/s18_history. storage.objects and storage.buckets permit SELECT at the grant layer and have 42 and two RLS policies respectively. Grants alone do not establish bucket or object access.

For objects created by postgres in public, the catalog records default table INSERT, MAINTAIN, REFERENCES, SELECT and UPDATE, default function EXECUTE and default sequence SELECT, UPDATE and USAGE for each of anon, authenticated and service_role. These are creation defaults, not proof of the current ACL of any existing object. New private objects and any narrowly exposed RPC require explicit ACL review.

public.money_receipts has RLS, three policies, authenticated SELECT, no anon SELECT, primary-key btree on id bigint, and nullable passport_id bigint, amount numeric and status text. Existing writer chain: app_private.s18_post_receipt(uuid), public.s15_staff_receipt_create(text,text,bigint,uuid,uuid,text,text,boolean), public.app_receipt_accounts_create(uuid,uuid,jsonb). Presence of the FK target establishes type compatibility only. Existing receipt and agency authorization constraints must survive integration. auth.uid() exists. All database observations used catalog/aggregate metadata.

## Dependencies, privileges, locks and preservation

**Order 0** binds a verified server-side subject, organization, Medical sector, order and current institution assignment. Specify a unique immutable relationship between the UUID used by 1–2 and the opaque MED- ID used by 3–5. Document trusted, transactionally consistent equivalents for every *_source row. None of the five files creates this mapping. Package order reflects business dependencies; several cross-package relationships are adapter contracts without SQL foreign keys. Each approved migration needs a controlled owner with database CREATE for schemas, authority over new objects and grant targets, USAGE and REFERENCES on referenced sources and USAGE/EXECUTE on auth.uid() as appropriate. Runtime callers must never inherit the migration owner. Audit function owner, schema ACLs, sequence privileges, role memberships and hosted default ACLs before rollout.

1. **Assignment** creates eligible_order, partner_capacity, offer, request, outbox and reserve. All five tables default-deny through RLS with no policies. reserve is invoker-only, revoked from PUBLIC. Partial unique active-order and partner-capacity indexes support contention checks. A future bounded worker resolves organization, availability and consent before locking the order and then the partner. A foreign institution must never enter the eligible pool. Preserve offers, reservation keys and outbox on rollback. Stop reservations and expiry workers together. This script has no explicit transaction wrapper; execute a future reviewed equivalent atomically.
2. **Documents** creates task, reviewer, revision, payable, outbox; preserve_provenance trigger and verify_current. Three policies bind task, reviewer and current revision reads. The active-revision partial unique index protects replacement. verify_current locks the task when finalizing. Its supplied reviewer argument requires server-bound verified identity and current assignment before any grant. The file grants no client read privileges itself. Revalidate the task-to-order mapping and active institution inside the transaction. Stop new upload, verification and payable creation while keeping prior immutable provenance and private blobs. Use an explicit transaction for a hosted replacement.
3. **Finance** creates price_version, order_terms, purpose_grant, receipt_link, provider_event, payable_link, request, journal_link and audit. Routines are immutable, has_purpose, visible, require_grant, admit_payment, bind_payable, check_terms, submit, decide and post. Three read policies plus column-scoped grants, authenticated workflow functions, evidence-only admission. Requires medical_finance_source order_authority/verified_payment/collection_payable/post_approved and REFERENCES on public.money_receipts(id). request_order_state and active_source_once protect queue and source replay. The new FK can take a SHARE ROW EXCLUSIVE lock on the existing receipt table and interfere with concurrent writes even when receipt_link is empty. Runtime processing locks terms, request, authority/evidence and receipt as applicable. Preserve receipts, journal links, audit and idempotency keys; freeze posting, reconcile by native reference and use separately approved compensating entries. No duplicate ledger.
4. **Marketing and communications** creates campaign, lead, attribution, outbox, callback_link, audit, event_rule, attempt and campaign_stream. Routines are immutable, has_purpose, require_purpose, draft_campaign, campaign_action, record_lead, link_order, eligible, enqueue, simulate_attempt and apply_receipt. Five read policies plus explicit authenticated and fixture-worker grants. Requires marketing authority, inquiry, campaign decision, template, recipient permission, business event, worker policy and delivery receipt; uses Finance order authority. Checks and FKs lock referenced authorities. attribution_campaign, outbox_frequency and audit_entity complement constraint indexes. Source inserts event-rule definitions only. Preserve consent, attribution, callbacks and deduplication history. Quiesce delivery and stop attempts before altering a contract.
5. **Operations** creates delegation, issue, notice, policy_proposal, audit, command_result. Routines are immutable, active_backup, actor_role, require_actor, visible_issue, visible_audit, critical_count, delegate, revoke_delegation, emit_notice, admit, finish, routine, action and propose. Five read policies and scoped authenticated commands/fixture-worker grants. Requires actor, backup_decision, signal, resolution, confirmation and Finance order authority. Indexes cover active delegations, open issue queues and audit history. Processing locks authority/evidence and issues; immutable proposals, notices and command replay history must survive a pause. Freeze commands and alerts, keep existing Central Workflow active.

Each package uses a new schema; none has an idempotent CREATE SCHEMA. Repeat execution against committed objects would fail. Inspect an interrupted transaction and migration history before retry; preserve committed history and forward-fix. Files 3–5 contain explicit BEGIN/COMMIT. No package requests historical backfills. For each, local times above measure one empty-schema install. Hosted elapsed time is unknown until staging with representative contention. Sprint 30 identified 19 FKs lacking a full unconditional leading child index. Review representative scoped query plans before selecting supplemental indexes. Avoid creating production indexes during live posting without a lock and load review.

## Combined rehearsal · VERIFIED LOCAL

A fresh native PostgreSQL 17.11 cluster used a private Unix socket, no TCP listener, and no hosted credentials. One connection applied the five exact candidate blobs in the above order. Preinstalled synthetic authority catalogs came from the Finance, Marketing and Operations PostgreSQL test fixtures, deduplicating auth.uid(), roles and order_authority. The sanitized existing receipt projection matched the observed id, passport_id, amount and status types/nullability. A synthetic sentinel receipt compared equal before and after. These adapters model interfaces, not the full hosted database or hosted default ACLs.

Combined result: **33 of 33 tables with RLS, 16 SELECT policies, 61 indexes, 25 SECURITY DEFINER routines, zero direct table INSERT/UPDATE/DELETE/TRUNCATE privileges for anon, authenticated or service_role on these 33 tables.** The five focused native suites in tests/security/medical-*-postgres.test.mjs passed **26 tests**, zero skipped or failed. They cover synthetic concurrent reservations, revision/payable uniqueness, three-actor finance, purpose and tenant boundaries, communication/receipt replay and delegated operations. This preserves the [Sprint 30 baseline](sprint-30.md). The runtime removed the disposable clusters after the checks.

## Operator checks and recovery

Before any new execution decision, pin and rehash the **adapted** candidate, review default privileges and review/worker replacements, inspect fresh Central schema drift, verify actual backup/PITR coverage and a separate recovery method for private storage objects. The historical full restore rehearsal remains owner-waived and unverified. Reserve an owner-selected low-traffic window with one named migration operator. Keep financial and communication workers fenced, monitor existing receipt throughput and abort on lock timeout or changed baseline. Use a short transaction-local lock timeout (proposed 2 seconds) and statement timeout (proposed 30 seconds for each additive package). Restart only after locks are clear. Data conversion, indexing large existing relations and operational canaries require separate measurements. A role with authorized metadata visibility can run the following queries before and after. Adapt the exact schema allowlist and expected counts when reviewing the actual hosted SQL.

```sql
SELECT current_setting('server_version'), count(*) AS migrations, max(version) AS latest
FROM supabase_migrations.schema_migrations;

WITH target(name) AS (VALUES ('medical_assignment_review'),('medical_documents_review'),
  ('medical_finance_review'),('medical_marketing_review'),('medical_ops_review'))
SELECT t.name, count(c.oid) AS tables, count(c.oid) FILTER (WHERE c.relrowsecurity) AS rls,
  (SELECT count(*) FROM pg_policies p WHERE p.schemaname=t.name) AS policies
FROM target t LEFT JOIN pg_namespace n ON n.nspname=t.name
LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relkind IN ('r','p')
GROUP BY t.name ORDER BY t.name;

SELECT n.nspname, c.relname, r.role
FROM pg_namespace n JOIN pg_class c ON c.relnamespace=n.oid
CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) r(role)
WHERE n.nspname IN ('medical_assignment_review','medical_documents_review','medical_finance_review',
  'medical_marketing_review','medical_ops_review') AND c.relkind IN ('r','p')
  AND has_table_privilege(r.role,c.oid,'INSERT,UPDATE,DELETE,TRUNCATE');

SELECT to_regprocedure('app_private.s18_post_receipt(uuid)') AS legacy_writer,
  to_regclass('public.money_receipts') AS receipts,
  to_regprocedure('auth.uid()') AS verified_subject;
```

Before opening any hosted feature, validate restricted column grants, default ACLs, definer search paths and executable-function allowlists, including the BYPASSRLS service role. Compare the baseline receipt DDL, native writer identity, migration history delta and existing agency-route health. Exercise owner versus foreign customer, assigned versus withdrawn/foreign institution, single authorized manager, scoped Master, cross-sector, expired/revoked subject, three independent finance actors and denied clinical authority using approved synthetic principals. Storage canaries must also deny foreign/replaced revisions and enforce a scan verdict, access-audit record and approved short TTL. On discrepancy freeze the new surface, roll back the active uncommitted transaction or withdraw new grants/workers via a reviewed forward migration; preserve objects with records and reconcile externally committed actions. Do not delete migration entries or drop a populated schema.
