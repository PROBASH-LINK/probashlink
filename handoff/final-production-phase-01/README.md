# Production preparation, Phase 01

**Full Restore Rehearsal Waived by Owner — Not Verified.** Phase 01 prepares source and a synthetic rehearsal. The database operator must separately authorize and record every production stage. Retain the original business rows, journals, role grants and document bindings throughout a reversal.

## Agency routing

| Agency | Central business schema | Native public authorization routine |
|---|---|---|
| AL ISLAH | public | app_can_access_record |
| THAWABET | thawabet | app_my_thawabet_access |
| SRP | srp | app_my_srp_access |
| MAHMUDA | mahmuda | app_my_mahmuda_access |
| FLY AYMAN | ayman | app_my_ayman_access |

The deployed Central dashboard reader covers the supported reads in [business-data.ts](../../src/lib/companies/business-data.ts). Each additional write, report or communication route requires its own authority for the same agency. Missing or ambiguous history stays unavailable.

## Dependency decisions

| Dependency | Decision | Supported behavior and release condition |
|---|---|---|
| Native agency tables, Auth and management | ACTIVE | Resolve session, schema, agency and native record. Preserve current login and scoped functions for existing staff. |
| Standalone agency endpoints | REPLACE for verified reads, UNAVAILABLE for unverified historical sources | Use the agency's Central gateway on supported paths. Four historical destinations lack a reachable database. Never substitute another agency or create a replacement record. |
| Fixed-destination lead projection cron | RETIRE in explicit Central communication or database mode | Skip before claiming a queue job. The staged dashboard-reader setting alone permits the separately enabled legacy worker. Resume only against a verified writer for that destination. |
| Historical direct scheduling/edits and related routes | RETIRE for legacy HQ writes | Retain authorized interview reads. The page explains the scheduling hold. Preserve independent supported native actions and their backend validation. |
| Agent signup, decisions and team directories | UNAVAILABLE for intake/approval, COMPATIBLE for scoped reads | Verified identity, organization, document handling and an atomic decision contract are prerequisites. A display name, phone or free-text leader does not establish authority. |
| Native Remote Staff | ACTIVE for verified native functions, UNAVAILABLE for unproven associations | Preserve native actor and proof controls. The two Security 01 packages require a separate review of parent and actor bindings and rollback. A missing passport or ambiguous staff association must remain unresolved. |
| Legacy HR, Manager and old Auth mappings | COMPATIBLE for current native duties | Preserve current access. Decide target roles per person, organization, team and explicitly enumerated permission. Never infer a Master or Central grant from a label. |
| Historical document URLs | REPLACE on supported paths | The signed gateway verifies the bearer, all relevant parents and the object before issuing short-lived access. The writer reserves the private destination, validates the file and finalizes under the authorized parent. Roll out per bucket after a deployed canary. |
| Notifications | ACTIVE for Official Meta and separately authorized native consumers | AI Center uses Official Meta. Staff OTP and the Remote Staff notification worker retain their independent legacy provider contracts until an approved replacement exists. |
| Historical reports, interview totals | UNAVAILABLE where source coverage is unresolved | Display a limited/unknown result. Preserve positive authorized observations and independent metrics. A source that actually proves a zero may report it. |

The seven target roles are Master Admin, Central Admin, Agency Admin, Finance Staff, Operations Staff, Team Leader and Marketing Staff. The original verified Master remains the highest authority. A Central Admin has at most three active agencies. The five dashboards are Master, Central, Agency, Unified Staff and Marketing. The three Unified Staff roles retain separate permissions. Audit and Workflow independently enforce agency, record, team and maker/checker boundaries.

## Operator references

- [Deterministic SQL package](../../scripts/phase01-migration/) and [source manifest](../../scripts/phase01-migration/manifest.json)
- [Runtime RPC contract inventory](../batch-02-sprint-19/rpc-contracts.json)
- [Per-bucket reader, writer, policy and cutover](../../scripts/phase01-documents/README.md)
- [Application and release order](../batch-02-sprint-20/README.md)

Obtain the dated private approval packet for the exact candidate, current Central fingerprints and PITR coverage. Complete the selected prefix's preflight, postflight and documented reversal controls before enabling application traffic. Later decisions cover identity grants, each storage cutover, merge/deploy and signed-in production acceptance.

Dated Sprint 19 recovery instructions describe the earlier decision. For the independent Finance reader, retain the owner's prior approval of the exact source bytes. In the separately opened execution window, verify the current three-function preimage and ACL, covered backup timestamp, reviewed rollback, and unchanged exact-value financial controls. This Phase 01 preparation does not open that window.
