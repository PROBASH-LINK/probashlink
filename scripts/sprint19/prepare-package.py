"""Build a deterministic offline approval inventory from the reviewed SQL and dated metadata captures."""
import argparse
import hashlib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("evidence", type=Path, help="Directory with captures and local rehearsal evidence")
args = parser.parse_args()
root = Path(__file__).resolve().parents[2]
dest = root / "handoff/batch-02-sprint-19"
evidence = args.evidence
read = lambda name: json.loads((evidence / name).read_text())


def save(name, value):
    (dest / name).write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n")


def item(p):
    return {"path": p.relative_to(root).as_posix(), "sha256": hashlib.sha256(p.read_bytes()).hexdigest()}


all_sql = sorted((root / "supabase/migrations").glob("*.sql"))
aliases = defaultdict(list)
versions = {}
for row in read("hosted-history.json"):
    versions[row["version"]] = row
    aliases[row["name"]].append(row["version"])

def local_history(p):
    version, name = p.stem.split("_", 1)
    v = versions.get(version)
    matching_names = aliases.get(name, [])
    if v:
        status = "version_and_name_present" if v["name"] == name else "version_name_conflict"
    else:
        status = "name_at_other_version" if matching_names else "no_version_or_name_in_central_history"
    return {**item(p), "version": version, "status": status, "sameNameVersions": matching_names,
            "hostedVersionMetadata": v, "rollback": rollback(p)}


def rollback(p):
    r = root / "supabase/rollbacks" / p.name
    if r.exists():
        return item(r)
    if "_sprint11_" in p.name:
        return item(root / "scripts/sprint19/deactivate-sprint11.sql")
    return None


history = [local_history(p) for p in all_sql]
drafts = []
archive = evidence.parent / "batch-02-sprint-11-20261124/reconciliation"
for p in sorted(archive.rglob("*.sql")):
    drafts.append({"reconciliationArchive": str(p.relative_to(archive)), "bytes": p.stat().st_size,
                   "sha256": hashlib.sha256(p.read_bytes()).hexdigest(), "disposition": "retained evidence; exclude from execution"})
destination_files = [item(p) for p in sorted((root / "supabase/destination-migrations").rglob("*.sql"))]
save("manifest-history.json", {"historyMeaning": "A missing history alias is not proof corresponding objects are absent. Statement-array digest is not a raw-file checksum.",
  "centralCatalogEntries": len(versions), "centralFiles": history, "destinationFilesOutsideCentralPlan": destination_files,
  "duplicateCentralLocalVersions": [v for v,n in Counter(r["version"] for r in history).items() if n>1],
  "retainedSprint11Drafts": drafts})

plan = [p for p in all_sql if re.match(r"\d{14}_sprint1[1-8]_", p.name)]
assert len(plan) == 15
versions19 = [p.name.split("_")[0] for p in plan]
# Edges refer to the SQL this release requires before the file can be applied.
parents = [[], [0], [1], [2], [3], [4], [4], [6], [6], [8,7], [9], [10], [11], [12], [12,13]]
qualifiers = [
 "Verified original Master helper, auth sessions/onboarding, protected grant schemas, routing agency registry.",
 "Validated Sprint 11 baseline, Master directory and routing-authority schema.",
 "Canonical work visibilities and follow-up writer, active Central assignments.",
 "Existing invitation, mapping and routing authority; review delegated staff columns.",
 "Verified native AL owners, ordinary staff/roster and private signed documents; finance adapter has independent writer guard.",
 "Optional AL operations adapter. Original Medical/Flight writer, trigger fingerprints and outcomes required for execution.",
 "Native lead authority and ownership, immutable marketing journal and current routing owners.",
 "Optional read-only channel metadata; unavailable provider sources remain unavailable.",
 "Requires exact Sprint 16 grant-ceiling contract and retained audit keys.",
 "Journal, finance, routing and provider adapters verify data source readiness independently.",
 "Audit read/export use reviewed prior adapters, protected append-only audit journal and own grant.",
 "Reads existing Sprint 15–17 private authority and proof helpers. No applicant data backfill.",
 "Creates tasks, history and internal grant keys; defer public access until receipt/reminder adapters exist.",
 "Installs private adapter for the original protected AL partial-cash writer. No automatic transactions.",
 "Completes reminder/audit adapters, upgrades Sprint 17 private functions. Expose completed 18 contract only after this commit."]
# Exact authored lock settings and affected DDL are derived from reviewed source, never inferred from file name.
stage_fingerprints = {s['name']:s for s in read('stage-fingerprints.json')}
candidates = []
for i,p in enumerate(plan):
    sql = p.read_text()
    affected = sorted(set(re.findall(r"(?im)^\s*(?:create(?:\s+or\s+replace)?|alter|drop)\s+(?:function|table|type|index|trigger|policy|schema)\s+(?:if\s+(?:not\s+)?exists\s+)?([\w.]+)",sql)))
    locks = re.findall(r"(?im)^\s*(?:set local lock_timeout\s*=\s*[^;]+|lock table[^;]+)", sql)
    candidates.append({"order":i+1,**item(p),"dependsOn":[versions19[j] for j in parents[i]],"runtimePrerequisites":qualifiers[i],
      "centralHistory":next(r["status"] for r in history if r["version"]==versions19[i]),"rollback":rollback(p),
      "ddlTargets":affected,"postMigrationCatalog":stage_fingerprints[p.name]["expected"],"quiescedCatalog":stage_fingerprints[p.name]["closed"],"publicRpcCount":stage_fingerprints[p.name]["rpcCount"],"lockStatements":[re.sub(r"\s+"," ",s.strip()) for s in locks],
      "operationalPause":"Use the verified release-level access package only when its complete 39-definition preflight passes.",
      "productionExecutedThisSprint": False})
batch_one = [item(p) for rel in ["security-sprint-01/remote-staff.sql","security-sprint-01/storage-compatibility.sql","master-finance-sprint-02/central-finance-read.sql","master-finance-sprint-02/central-finance-read.rollback.sql"]
             for p in [root / "supabase/reviewed-auth" / rel]]
save("manifest-forward.json",{"centralTarget":"qxuxaymcsrjpzjserwzd","sourceBase":"117764d1ca15ca15cdccd6a606db927e66e05502",
                           "orderedSprint11To18":candidates,"separatelyReviewedBatch01Packages":batch_one})

expected = read("expected-rpcs.json")
hosted = read("hosted-functions.json")
assert len(expected)==39 and len({r['identity'] for r in expected})==39
contract = []
for row in expected:
    name=row['name']
    definitions=[i for i,p in enumerate(plan) if re.search(r"create\s+(?:or\s+replace\s+)?function\s+public\."+name+r"\s*\(",p.read_text(),re.I)]
    assert definitions,name
    matches=[r for r in hosted if r["name"]==name]
    matched=next((r for r in matches if r["args"]==row["arguments"]),None)
    if not matches: status="missing"
    elif not matched: status="installed_incompatible_signature"
    else:
        compatible= matched["result"]==row["result"] and matched["definition_sha256"]==row["definition_sha256"] and matched["definer"]==row["security_definer"] and \
           matched["volatility"]==row["volatility"] and row["search_path"] in (matched["config"] or []) and all(matched.get(k)==row[k] for k in ("anon","authenticated","service_role")) and matched.get("public")==row["public_execute"]
        status="installed_compatible" if compatible else "installed_incompatible"
    num = int(name[1:3])
    scopes = {
      11:"Verified own Auth session, original/delegated Master authority or scoped grant-mutation path; no unverified identity promotion.",
      12:"Verified platform Master. Directory reads use selected agency or subject; mutations require expected version, confirmation and journal.",
      13:"Verified Central Admin and active selected agency. Underlying key, record and current assignment are rechecked for record operations.",
      14:"Current Agency Admin grant and agency/record binding, or invitation recipient's own verified identity. Delegations remain within the issuing grant.",
      15:"Selected staff role and current agency permission; own or verified-team record. For receipts and operations the separate native actor/record and version rules also apply.",
      16:"Current Marketing grant and native lead/inquiry ownership or permitted scoped views. Updates verify current record version and journal.",
      17:"Selected verified role, agency, audit/time filters and personal/team boundaries. Export requires additional permission, confirmation and journal.",
      18:"Verified role and active agency with current membership/assignment, delegated permission and source ownership. Master platform reads are independently gated; commands require explicit nonce/confirmation and current version."
    }
    special={
      's11_access_context':'Returns only the authenticated actor’s supported authorities and assignments. Verified platform Master requires independent original/delegated proof.',
      's11_set_platform_master':'Verified original platform owner only; target user, expiry, confirmation and journal. No ordinary agency membership substitutes for Master origin.',
      's11_set_agency_grant':'Verified Master or narrow verified staff delegation in later override. Subject and agency are bound, role ceiling enforced; Central fourth assignment denied.',
      's12_master_overview':'Verified platform Master; aggregated directory/agency/grant counts. No individual subject selected.',
      's12_master_activity':'Verified platform Master; bounded, minimized journal rows.',
      's13_central_agencies':'Current user with verified Central role; lists own active assigned agencies only.',
      's14_my_invitations':'Recipient sees their own invitations through verified Auth identity.',
      's14_answer_invitation':'Bound recipient and pending invitation; confirm/accept or decline, active delegation and subject checks.',
      's15_staff_context':'Self context lists only active supported staff roles for verified actor.',
      's16_marketing_context':'Verified actor lists only their own permitted Marketing memberships.',
      's17_audit_export':'Additional audit.export grant, confirmed request/nonce, bounded filters, current actor/record scope and protected journal.',
      's18_workflow_action':'Rechecks actor/participants, exact selected agency, native-record binding, active team, grant, confirmation, nonce and version; finance also checks independent verifier/approver and current native receipt terms.'}
    contract.append({**row,"sourceOrders":[i+1 for i in definitions],"rollbackRefs":[(rollback(plan[i]) or {"path":"handoff/batch-02-sprint-11/README.md"})["path"] for i in reversed(definitions)],
       "sourceScope":special.get(name,scopes[num]),"hostedStatus":status,"hostedDefinitions":matches})
save("rpc-contracts.json",{"target":"qxuxaymcsrjpzjserwzd","basis":"Direct pg_catalog SELECT. No live function invocation. SQL function dependencies include transitive qualified identifiers present in the local fixture; dynamic SQL is reviewed with the source adapters and independent object preflight.",
    "expectedCount":39,"presentByName":sum(bool(r['hostedDefinitions']) for r in contract),"perRpc":contract})
