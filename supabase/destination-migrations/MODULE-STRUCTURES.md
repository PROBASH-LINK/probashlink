# Company business module structures

The versioned SQL in each company directory targets one Supabase project. Its transaction checks the existing lead_inbox.installation agency and project reference and stops on a missing or mismatched identity. The module-structure-manifest.json file records the SHA-256 of the scalar and module packages that passed local PostgreSQL rehearsal and were applied to the four projects on 19 November 2026.

| Company | Project | Supplemental tables verified | Existing business tables kept by the supplement |
|---|---|---:|---|
| THAWABET | yuiwevtkskpnadgxshoz | 49 | — |
| SRP INTERNATIONAL | ubeopzisaiymwguqchvm | 46 | paid_services_private.requests, payments and audit |
| MAHMUDA GLOBAL | pkvklrqjievifymscozs | 49 | — |
| FLY AYMAN | xwrkcgiqbeksczvwqgux | 49 | — |

## Order within a destination

1. Verify the project in the authenticated database console and its registered lead_inbox.installation row.
2. Run the selected company's 20261118184958_company_scalar_helpers.sql. It installs receipt minor-unit conversion/validation and phone normalization. MAHMUDA and FLY AYMAN additionally use their own contract and amount validators. The existing compatible SRP phone helper keeps its ACL.
3. Use 20261118184959_company_business_tables.sql for the company-owned tables. This is the prerequisite for the local passport, staff, and finance record structures.
4. Use 20261118185000_company_module_structures.sql to prepare the shared-domain tables in this company's project. Run the matching SELECT under its verify directory for the postflight. All 193 new tables had RLS enabled, zero runtime-role table grants and zero application policies at installation.

The scalar stage verifies the routine signature and definition on replay. The module stage stops on an unrelated existing relation, incompatible routine, schema or trigger drift, unexpected privilege, or a wrong project marker. It fingerprints new tables including their column/default specifications, constraints, indexes, RLS and triggers. Keep the database transactions intact. Application enablement requires the relevant record authorization, verified identity mapping, company-specific configuration and synthetic read-back. If application release needs to pause or roll back, keep these additive tables; review newly written records before changing routing.

## Module coverage

The company schema holds its regular bigint passport registry. The processing-only UUID passport registry is a distinct relation. Source FKs for ordinary passports reference the appropriate company-owned registry. Native actor FKs continue to reference the destination auth.users. FK selection does not create a Central or destination identity.

The supplement covers Master finance idempotency and KSA parties, receipt account/transfer/audit structures, private passport file metadata, immutable medical registration and exemption guards, medical payment proofs and receipts, paid-service requests and payments, workflow records, both Manpower/EC flows, MOFA schedules, OKALA groups/documents/issuances, and Takamol jobs, attempts, events, documents and uploads. MAHMUDA and FLY AYMAN retain internal contract-finance history and snapshot protections. The routines and structures install without operational rows, company payment credentials, external providers, message dispatch, cron, new application privileges or Storage bytes.

Organization-bound receipt creation, AL medical center rotation, provider-backed delivery, private token handoff, AL-specific payment defaults, ACL-dependent financial lookups and the AL-only manpower eligibility threshold remain separate dependencies. The complete 19 November source route and catalog inventory, per-table deferred-trigger list and local/hosted evidence are under the shared release workspace's output/destination-schema-connection-20261119 directory.

## Project-bound connection install

After the module structures, the applied connection package is 20261118185001_company_business_connection.sql inside the selected company's directory. Its matching verify/20261118185001_company_business_connection.sql is read-only. connection-install-manifest.json records the target and SHA-256 of both files. Installation binds the private mapping table to this single physical company and project. It creates zero mappings. The invoker RPC exposes an enabled mapping only for the verified subject and the accepted Central issuer.

On a fresh target, verify the installation marker and run the project-bound installer once. On an existing target, run the versioned verification and verify/company-business-connection-compatibility.sql first. The classifier reads metadata only. The scoped_base result identifies the expected RPC body, validated target constraint, subject-and-issuer SELECT policy, RLS and browser role grants. Review effective privileges, enabled mappings and foreign mappings in the versioned verification. An already installed package deliberately stops a repeat with EXISTING_CONNECTION_CONTRACT_VERIFY_FIRST. The transaction preserves existing objects and rows.

The earlier root-level 20261118174325_company_business_binding.sql is a historical, broader contract that also introduces the service-role website-reply operation. It belongs to a different rollout path. Installing the historical file against an already scoped target stops at its existing schema. Installing the project-bound package over the historical one stops at its preflight. A legacy_broad_review or existing_contract_review result calls for reconciliation of the current mapping rows, policies, privileges and reply integration before any separately reviewed change. The per-target install performs no automatic conversion. Additional authenticated Master review, website-reply activation, target identity enrollment and real customer operations are separate stages.

## Row formatting helpers

20261118191200_company_row_helpers.sql follows the module structures in each company directory. receipt_accounts_private.label formats the bank, account name and account number already present in its argument. paid_services_private.present projects the supplied paid-service request into the documented display fields, representing document presence as a boolean. Both are immutable, use invoker permissions, read no relations and grant execution only to their owner. The SRP installer verifies the existing paid-service function without modifying it. An unexpected function definition, effective runtime privilege, owner, missing tracked SRP function or incorrect project marker aborts the transaction. The same-named SELECT under verify checks both definitions, privileges and trigger attachments without selecting any account or request records.

Run the project-specific helper verification in the same verified destination after an install or replay. Calling either formatter from a future business endpoint still requires its normal actor, row visibility and document checks before supplying the row.

## Company connection and business actions, 19 November

Company selection starts at the server registry in `src/lib/companies/business-project.ts`. Normal company-scoped actions require current Central identity and membership, a verified destination identity, and the destination's record/action checks. The separately authenticated protected-Master bridge exposes only its configured work-category operations. Privileged Storage or settlement operations use `business-service.ts` after actor and record authorization. Neither development builds nor the impact checker apply migrations.

| Consumer | Applicable projects | Versioned dependency or release condition |
| --- | --- | --- |
| Protected Master category list | All four agency destinations | 013000, one per-project owner commitment. The reviewed target actions are initially disabled. |
| Specialized category editor | MAHMUDA and AYMAN | 014500, plus local pricing policy, idempotency journal and explicit write authorization. The original general list in SRP and THAWABET has its original capabilities. |
| Website lead intake | MAHMUDA and AYMAN | 020000 followed by 021900. Native assignment checks local eligibility and rotation. Eight per-company constrained private tables. Genuine roster and lifecycle authorization are release prerequisites. |
| Merchant, medical queues | Four companies for merchant isolation. AL for its two source-derived queue selectors and lease correction | 022000 merchant configuration. 022001–022003 on AL. The same selector versions in agency directories need their actual native contracts before installation. Original AL payment identity stays AL-only. |
| Passport Reader and private files | All four agency destinations | 20261118200253 creates the sibling tables of the existing file registry. 022500 binds retry keys to draft files. 023000 adds company/subject/role/file checks. 023520 verifies an immutable registered digest using the exact private reservation after the server reads and validates actual bytes. |
| Operations passport, work, and scan | All four agency destinations | 023500 adds the original company's Operations actors, selection, registration and audited work transactions. 023550 adds atomic registration/attachment, immutable request-to-file mapping, exact document authorization and runtime capability checks. Use the latest verified successor for the record-view function when checking drift. |
| SRP native target Master | SRP only | 020100 preserves the verified existing local auth/staff pairing, disabled pending controlled activation. |
| Native finance and published pricing | MAHMUDA and FLY AYMAN | 034000 installs the company's twelve private calculation and payment helpers and its existing public pricing function. Each verification query checks all thirteen native definitions, owners and exact grants. Authenticated money actions additionally depend on the live Central caller and the verified destination staff, action and record permissions. |
| Native finance actions and private payment slips | MAHMUDA and FLY AYMAN | 041000 installs eleven application RPCs and four private routines per project under owner-only grants. Checkout uses the existing merchant-bound successor from 022000. Installation requires twenty prerequisite routine signatures and twenty-seven local relations with RLS or invoker views. 040900 supplies the six actor and record permissions and sixteen verified principal references. Central 043100 and target 043200 check current caller authority. 044000 imports each project’s own approved policy and settings with a source digest. 050000 supersedes the three legacy identity lookups. Verify 050000 for the current fifteen fingerprints. |
| Separate website inquiries | MAHMUDA and FLY AYMAN | 034500 follows 021900. It binds a form submission to its own visitor and request key, preserves retry semantics and requires an explicit inquiry when a conversation cannot be resolved safely. Verify the three postflight results per target and retain the original roster and outbound delivery gates. |
| Storage | AL baseline plus all four targets | `storage-buckets.json` and the generated catalog release gates cover bucket origins, access level, size, MIME and policy drift. File contents require independent checksums and recovery evidence. |

Short versions in the table have the prefix `20261119`. Destination-specific file names, SHA-256 and the hosted postflight belong in the project application receipts. Before replay, verify current object fingerprints against the latest successor. Some additive files intentionally stop on an existing object. Keep original and successor receipts together. Preserve previously stored agency records and the existing SRP sequences and object catalog.

`scripts/company-business-schema/DEVELOPMENT-IMPACT.md` explains how to trace changes from a module to its projects, SQL and tests and compare a read-only catalog capture. The test suites include company-specific native PostgreSQL behavior, SHA-256 byte verification, revocation and role checks, and candidate-only application transports. Authenticated application read-back, record isolation and migration are separate release decisions. A source-only layout change that adds no database requirements has no database migration target.

The native MAHMUDA and AYMAN catalogue editors use 050600 for deterministic stale-revision and pricing conflicts, surfaced as HTTP 409. In a staged application the exact workspace write mode `primary-catalogue-only` and the two per-company switches admit the bound catalogue editor while the other workspace writes stay closed. Deploying the website or running the development build does not apply these SQL files.

### Candidate 2026.11.19.5

| Business operation | Authority and projects | Versioned dependencies |
|---|---|---|
| Fit Card search and company-branded PDF | Company-specific exact-passport lookup in each agency. Original Master can use the bound workspace path. THAWABET/SRP HR is assignment-scoped. MAHMUDA/AYMAN retain their existing HR visibility. | All four agencies 052000 and 053800. PDF export rechecks the record. The authenticated user never receives a service key. |
| Master passport and workflow directories, Police Clearance | Central verifies the current original Master, session, agency-owner membership and organization. The destination checks its project, caller commitment and issuance time. Search, total and pagination follow the installed business schema. Police updates require the displayed previous value and an idempotency key. | Central 052500. Agencies 052501, 054000 and 054700. The direct writer accepts Police Clearance. Medical referral and departure actions require the protected service command. |
| Master KSA, savings and debt | Project-owned ledger, repayment receipts, durable financial author and validated staff references. Record changes are concurrency checked. Staff transactions without a country stop the country report. | Four agencies 052501, 054500 and 054700. Staff and country values are supplied by a verified business operation. No financial backfill or country default. |
| Management passport documents and finance slips | Exact company, record, file and private object. Management opens a same-origin endpoint. Private attachment URLs and content are checked before delivery. Reader documents also recheck the selected passport. | Website change on all four. MAHMUDA and AYMAN finance slips use their existing finance authorization and matching private bucket. |

Read the receipts for the latest successor of each routine. The optional server settings `<COMPANY>_MASTER_WORKSPACE_MODE=bound-master` and `<COMPANY>_MASTER_WORKSPACE_WRITES_ENABLED=true` affect live routing when installed on production. Keep them off until the company-specific release is approved. Development builds never install these migrations. The bound Master is independent of the general staff-binding registry and does not authorize other roles.
