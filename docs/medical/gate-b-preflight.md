# Gate B Phase 3 · Central SQL preflight

**25 November 2026, Asia/Dhaka.** The read-only catalog matches the checked SQL prerequisites below. The proposed execution stays on hold pending the independent recovery, coordination, named operator and calendar gates in the [decision matrix](gate-b-go-no-go.md). No hosted SQL package, physical backup, restore, business transaction or permission change was executed during this inspection.

## Pinned execution artifact

Local checkout `6010d49fba1dbcbdddbc66f277d57f5773ad2670`, tree `d338b63405f37846a89b233d5b9f7e58a4d3bb29`. Reassembling the six inputs produced bytes identical to the [stored transaction](../../output/medical-gate-b-phase2-20261125/medical-integration.sql). SHA-256 is **`566dbd251baaefe5b13be09310b4ced82240f3f69c1fc2603f1c4614237a2529`**.

| Order | Input in docs/medical | SHA-256 |
|---|---|---|
| 1 | gate-b-authority.sql | `3fb4d56654675a339f492481da645a5c1393bbf244f89a07b4412f7d3094d120` |
| 2 | document-revision-proposal.sql | `da3d5af0f0cc05b78b324218c82dbcd5babd0da2583b1181b8575e42c30d0ec1` |
| 3 | gate-b-storage.sql | `eb8f8affd348a8b6198fcfc167949f5c489c32a59faf4af930b01f46ecda922d` |
| 4 | gate-b-finance-source.sql | `ece3bba5a2e232ac0f81e1be4bbbb30f130800caec86ec6d79f90f335fa76891` |
| 5 | payment-settlement-proposal.sql | `beb28ad8f6efa017bc039cfe11ae8933887f792938da4f04a834c448e620a1aa` |
| 6 | gate-b-finance-writer.sql | `6636bd2288cbe6bbb6918270e510322d3a494c2baab918ea96df9a4c540a31e7` |

The accepted artifact has one outer BEGIN at line 1, COMMIT at line 1220, 2 s lock timeout and 30 s statement timeout. Never execute the individual constituents. Interim Finance grants from the historical constituent are revised before the one commit. The unattached assignment, Marketing and Operations preview proposals remain excluded. No package byte changed in this phase.

## Hosted catalog

The management API returned PROBASH LINK Central, `qxuxaymcsrjpzjserwzd`, ACTIVE_HEALTHY, ap-southeast-1. Its SQL endpoint answered at 11:28:49 Dhaka, PostgreSQL 17.12. The current catalog contains **273** migration records through **20261124191914**. An ordered comma-joined version inventory has MD5 `9ff96b1184405d093b104fa5f4673cdc` for drift comparison. This fingerprint covers version strings only. No history row was added or edited. A raw transactional install does not record a Supabase migration entry itself. Record the approved execution method and deployment evidence; do not manually rewrite history.

- Five target schemas, the new evidence role, the bucket name, native receipt column, new public RPC names, both new native policy names and new receipt trigger name have zero collisions. Existing legacy trigger and journal CHECK match their expected shape.
- Five company keys match both Central company config and routing agency. Central orders retain UNIQUE (company,id). Required current Auth identity/session fields, customer account columns, S11 agency and role grant columns, auth.uid(), auth.jwt(), S11 actor/Master helpers, native receipt-post, audit and payment-evidence objects exist. All seven checked critical relations have RLS enabled. All 58 public tables have RLS and the public schema has 139 policies.
- The required PostgreSQL core UUID, SHA-256 and advisory-lock hash helpers exist. plpgsql and pgcrypto are installed. The bundle creates no extension. Storage contains 41 buckets, all private, with 42 existing object policies. There is no Medical bucket. An aggregate existence check found zero object rows with NULL bucket_id. The new restrictive policy excludes ordinary access to the new bucket and would also deny an orphan NULL bucket_id. The column is nullable and has a bucket FK. Recheck this condition at execution; non-null pre-existing bucket IDs pass this new predicate. No object key/content was accessed.
- At 11:31:45 Dhaka, the live aggregate baselines were 646 native receipts, 89 native journal entries, 57 receipt posts and 10,273 Storage object metadata rows. Counts are drift indicators, not a row-level integrity proof or private-byte backup. Recapture at the coordinated window.
- The SQL connector executed as postgres with CREATEROLE, database CREATE, BYPASSRLS and no superuser flag. It owns the native receipt/journal tables and both Finance report functions. It has bucket INSERT and REFERENCES on the six checked cross-schema targets (auth.users, customer_private.accounts, Central orders/company_config, native accounts/receipts). storage.objects is owned by supabase_storage_admin. The postgres role cannot assume that role, but the hosted `supautils.policy_grants` setting specifically delegates policy DDL on `storage.objects` to postgres. This catalog evidence supports the database role's capability. It does not identify Miraj's personal account, prove retention/restore permissions, or reserve an exclusive production window. No DDL permission probe was run.

## Native Finance compatibility and side effects

| Checked object | Hosted pre-install SHA-256 | Exact successful post-install SHA-256 |
|---|---|---|
| public.app_alislah_daily_operations(uuid,date,date,text) | `913551094972ba654d9f6427d3ebdca172811db4135a3d61dc2890a14a6c35f5` | `ce89929ca5cec33d4ee24196affc444684ac2cf0f558d9d17ea1a9ce1be3c291` |
| public.master_company_finance_receipts(text,text) | `3f0eb9e606152932204712e73b2f0022a8f53c6b7019d49400cc1bf638bc86b9` | `4e608146f8a19659ad03cc21a875567c4fe54e159b29085e3c2382cd5e144942` |

The prior source hashes must match before replacement; the new source hashes must match afterward. The package updates the second report's pin on the first. Existing native recruiting receipts remain in their existing scoped aggregates. Future Medical-tagged rows are excluded from these passport-based aggregates. Runtime Medical capture checks both adapted definitions and fails on later drift. A future Batch 01–02 application or migration that restores old definitions must be reconciled before release.

The validated pre-install journal CHECK hash is `ff3854e4ce921f6046570c5106d9b5b8033229b592870138e441a27ac8b739fc`. The checked native bodies link app_private.s18_post_receipt(uuid) → public.s15_staff_receipt_create(text,text,bigint,uuid,uuid,text,text,boolean) → public.app_receipt_accounts_create(uuid,uuid,jsonb). All three are retained. The native accounting configuration enforces company='alislah'. That constraint proves the existing chart scope only; it supplies no Medical merchant or posting authority.

The transaction creates five opaque tenant keys and one empty private bucket, and projects any pre-existing bindings from its newly created empty registry. No historical receipt row is rewritten and it performs no financial posting during installation. It does make consequential DDL changes:

- A nullable medical_payment_intent column and restrictive row policy on public.money_receipts, plus an insert/update guard. The accepted legacy mapping trigger is replaced to run on ordinary receipts with a null Medical intent. Its target function is preserved.
- Replacement of journal_kind_check with the legacy values plus four Medical kinds. The replacement is NOT VALID, enforces new writes and leaves historical checking for a separately scheduled validation. The old trigger and CHECK are removed only as explicit replacements inside the transaction.
- The two body-pinned native reports change as detailed above. One policy on the newly created Finance payable table is replaced within the same transaction. No old tables, schemas, user accounts, native receipt rows, buckets or objects are dropped. The original synthetic MR-1030, historical field projection and unchanged native chart behavior are covered by the accepted Phase 2 rehearsal. Hosted business-row reads/writes were not used to claim hosted post-install behavior.

## Effective access and activation

The hosted postgres creator has zero global default-ACL overrides. The public schema has explicit table, sequence and routine defaults for anon, authenticated and service_role. A narrow disposable check installed the identical pinned bytes with the observed public default privileges. New schema/function metadata showed **31 RLS tables, 60 indexes, one private view, one sequence, six SELECT policies on new tables, and 39 new functions including 25 fixed-search-path SECURITY DEFINER functions**. Two additional restrictive policies affect existing native tables. New function counts are authority 6, document review 2, Finance review 11, Finance source 11, Storage 1 and public 8. Effective executable functions below require both schema USAGE and EXECUTE, including inherited PUBLIC grants.

| Principal | Reachable newly introduced functions after commit |
|---|---|
| anon | 0 |
| authenticated | 15. Order scope and six Storage RPCs in public; three Finance source functions and five Finance review/policy functions in private schemas. Per-call auth, order and purpose checks still apply. |
| service_role | 1, the private-scanner verdict RPC in public. The existing privileged Storage service channel retains its bypass capabilities and must stay server-only. |
| medical_finance_evidence | 2 private Finance attestation functions, capture and confirm_disbursement. The new role is NOLOGIN, NOINHERIT, NOBYPASSRLS, with no application memberships provisioned. Verify role administration and memberships after commit. |

The only new routine retaining an explicit/default PUBLIC EXECUTE ACL is medical_documents_review.preserve_provenance(), an invoker trigger routine in a schema without public or anonymous USAGE. Direct API table/column write grants on new tables remain zero. Hosted roles show no anon→authenticated, anon→service_role or authenticated→service_role membership. Immediately after the isolated install there were five scope keys and zero order bindings, grants, assignments, merchants, intents and verified payments. The transaction does not provision Customer/Partner identities, staff, accounting authority, a merchant, an evidence worker login, WhatsApp recipients/templates, dispatch, onboarding, or clinical processing. The install-only decision must preserve those zero counts and the application activation hold.

## Locks, timing and abort criteria

At 11:28:47 Dhaka, excluding the monitoring session, the selected receipt, journal, Storage and authority target relations showed zero granted or waiting relation locks. No database lock waiter or actively executing matching Finance statement was observed in the companion aggregate samples. These checks are instantaneous. Seven enabled pg_cron jobs run every minute (GMT scheduler), including official Meta dispatch, AI workers/recovery and call cleanup. Their command texts do not directly name Finance; indirect work or concurrent application requests remain possible. Over the preceding 30 days the native journal recorded 89 entries, including **five** on one Dhaka date between 02:00 and 04:00. That window requires explicit operational coordination.

An FK on the native receipt target may conflict with writers. ACCESS EXCLUSIVE locks on native receipts/journal can block both readers and writers until commit. The 30-second timeout applies per statement; use a separately bounded client/maintenance procedure and monitor the entire transaction. Phase 2 intentionally held a competing receipt write lock in the disposable cluster. SQLSTATE 55P03 caused full rollback, then the sole deliberate retry succeeded and preserved the synthetic receipt. The 41 ms local uncontended run is not a hosted duration estimate.

Abort on pin drift, unaccounted grants/DDL, concurrent release/change, incomplete recovery proof, lock timeout, lost operator coordination or ambiguous connection/commit state. Verify transaction outcome/catalog/history before considering a bounded new attempt. Never terminate another operational session to force this install. After commit, retain data and disable new writers while confirming a separately approved forward-recovery plan. Existing native reports must have the *adapted* hashes on the table above, unrelated source and ordinary receipt behavior stay preserved. A full database rewind can discard subsequent business writes and does not recover private object bytes.
