"""Compile a shareable, read-only release baseline from operator-captured structure metadata."""
import argparse
import csv
import hashlib
import json
import re
from pathlib import Path

sha = lambda b: hashlib.sha256(b).hexdigest()


def build(root, repo, version):
    old = root / "destination-schema-connection-20261119"
    new = root / "company-business-completion-20261119"
    prior = root / "company-parity-cutover-20261118"
    fingerprints = {}

    def data(path):
        raw = path.read_bytes()
        fingerprints[path.name] = sha(raw)
        return json.loads(raw)

    deps = data(old / "MODULE-DEPENDENCIES.json")
    relations = data(old / "MODULE-RELATIONS.json")
    refs = deps["verifiedRefs"]
    paths = {}
    for entry in deps["entries"]:
        paths[entry["path"]] = [entry["module"],entry["source_sha256"]]
    # Preserve the dated role/action inventory as test cases only. It never supplies permission.
    checks = {}
    parity_file = prior / "PARITY-MATRIX.csv"
    fingerprints[parity_file.name] = sha(parity_file.read_bytes())
    with parity_file.open(newline="") as reader:
        for row in csv.DictReader(reader):
            by_module = checks.setdefault(row["source_file"], {}).setdefault(row["module"], {})
            cases = by_module.setdefault(row["role"], {}).setdefault(row["action"],set())
            cases.add(row["company"])
    for domain in checks.values():
        for roles in domain.values():
            for actions in roles.values():
                for action in actions:
                    actions[action] = sorted(actions[action])
    # Use current filenames and actual SQL Editor receipts. A local manifest alone cannot prove hosted state.
    released = {}
    def bind(path, fingerprint):
        if not re.fullmatch(r"[0-9a-f]{64}", fingerprint):
            raise ValueError("Invalid SQL receipt digest")
        if path in released and released[path] != fingerprint:
            raise ValueError("Conflicting SQL receipt for " + path)
        released[path] = fingerprint

    previous = data(old / "applied.json")
    for company, receipts in previous.items():
        for receipt in receipts:
            if receipt["agency"] != company or receipt["project_ref"] != refs[company]:
                raise ValueError("Historical project binding does not match")
            canonical = {
                "scalar_helpers":"20261118184958_company_scalar_helpers.sql",
                "agency_business_structure":"20261118184959_company_business_tables.sql",
                "additional_business_modules":"20261118185000_company_module_structures.sql",
                "business_connection":"20261118185001_company_business_connection.sql",
                "private_row_helpers":"20261118191200_company_row_helpers.sql",
                "closed_finance_views":"20261118191145_finance_effective_views.sql",
            }
            name = canonical.get(receipt["step"])
            if not name:
                raise ValueError("Map the newly observed hosted migration step explicitly: " + receipt["step"])
            bind(f"supabase/destination-migrations/{company}/{name}", receipt["sha256"])
    for company, details in data(old / "FINANCE-VIEWS-MANIFEST.json")["companies"].items():
        live = data(old / "FINANCE-VIEWS-LIVE-RECONCILIATION.json")[company]
        if live["views"]==3 and live["postconditions_per_view"]==6:
            bind(f"supabase/destination-migrations/{company}/20261118191145_finance_effective_views.sql", details["apply_sha256"])
    for receipt in data(new / "hosted-migration-receipts.json"):
        company = receipt["company"]
        if (refs[company] != receipt["project"] or not re.fullmatch(r"[0-9]+_[a-z0-9_]+\.sql", receipt["version"])
                or not receipt.get("postflight")):
            raise ValueError("Current project or release path mismatch")
        bind(f"supabase/destination-migrations/{company}/{receipt['version']}", receipt["sqlSHA256"])
    # These separately captured AL receipts identify a source migration by version.
    # A short version must resolve to exactly one canonical migration filename.
    for name, catalog_key in (("central-medical-list-receipt.json", "result"),
                              ("central-medical-delivery-receipt.json", "catalog"),
                              ("central-medical-lease-scope-receipt.json", "after")):
        capture = new / name
        if not capture.is_file():
            continue
        receipt = data(capture)
        version = receipt["version"]
        if receipt["project"] != refs["alislah"] or not receipt.get(catalog_key) or not re.fullmatch(r"[0-9]+(?:_[a-z0-9_]+\.sql)?",version):
            raise ValueError("Invalid Central migration evidence")
        if version.isdecimal():
            matches = sorted((repo / "supabase/migrations").glob(version + "_*.sql"))
            if len(matches) != 1:
                raise ValueError("Central receipt requires one matching migration")
            version = matches[0].name
        bind("supabase/migrations/" + version, receipt.get("sha256") or receipt["sqlSHA256"])
    receipts = {}
    for format_name in ["module-structure-manifest.json", "connection-install-manifest.json"]:
        for company, info in data(repo / "supabase/destination-migrations" / format_name)["projects"].items():
            if refs[company] != info["projectRef"]:
                raise ValueError("Local project manifest ref mismatch")
            for name,h in info.get("sqlSha256", {info.get("install",""):info.get("installSha256","")}).items():
                receipts[f"supabase/destination-migrations/{company}/{name}"] = h
    tables = {r["schema"]+"."+r["relation"]:{"foreignTables":sorted(set(r["sourceForeignKeys"].values())),
            "sourceTriggers":r["sourceTriggers"],"rls":r["sourceRls"]} for r in relations["tables"]}
    # The catalog captures contain only metadata in the named company schemas.
    core = {}
    for company in ("thawabet","srp","mahmuda","ayman"):
        entries = data(old / f"{company}-tables-post.json")
        core[company] = {r["schema_name"]+"."+r["object_name"]:sha(json.dumps(r,sort_keys=True,ensure_ascii=False,
                 separators=(",",":")).encode()) for r in entries if r["kind"] in ("r","S")}
    historical_calls = {name:{"rpc":info["observedRpcNames"],"relations":info["observedRelationNames"]}
                        for name,info in deps["modules"].items()}
    storage_path = repo / "supabase/destination-migrations/storage-buckets.json"
    storage = data(storage_path)
    if any(storage["projects"][c]["projectRef"] != ref for c,ref in refs.items()):
        raise ValueError("Storage manifest has a mismatched project binding")
    return {"storage":{"version":storage["version"],"manifestSha256":sha(storage_path.read_bytes()),
        "contracts":storage["moduleContracts"],"projects":{c:{b["id"]:[b["public"],b["state"],b.get("moduleContract")] for b in m["buckets"]}
        for c,m in storage["projects"].items()}}, "version":version,"schemaVersion":1,"refs":refs,"centralAuthRef":refs["alislah"],"evidenceSha256":fingerprints,
        "entries":paths,"historicalModuleHints":historical_calls,"roleActionTestCases":checks,
        "sourceTables":tables,"sourceRoutines":relations["sourceProcedures"],"readinessNotes":relations["perDomainReadiness"],
        "localManifestSql":receipts,"hostedReceiptSql":released,"coreCatalog":core}


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("evidence_root",type=Path)
    parser.add_argument("output",type=Path)
    parser.add_argument("--version",required=True)
    args=parser.parse_args()
    document=build(args.evidence_root,Path(__file__).resolve().parents[2],args.version)
    args.output.write_text(json.dumps(document,sort_keys=True,ensure_ascii=False,indent=1)+"\n")
