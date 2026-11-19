# Development impact, database routing and release drift

Run these commands from the existing website checkout. The tool reads local files, Git history and separately exported catalogs. It emits JSON to stdout and has no database client, deployment or apply operation.

```sh
node scripts/company-business-schema/impact.mjs impact --base HEAD src/app/globals.css src/app/api/master/company-finance/route.ts
node scripts/company-business-schema/impact.mjs impact --working-tree
node scripts/company-business-schema/impact.mjs module passport-reader
node scripts/company-business-schema/impact.mjs inventory > /private/review/current-inventory.json
node scripts/company-business-schema/impact.mjs drift
node scripts/company-business-schema/impact.mjs drift --catalog /private/review/verified-catalog-export
node --test tests/security/company-development-impact.test.mjs
```

The manifest `impact-baseline.json` contains non-customer metadata from the verified project map, earlier module/dependency inventory, core table and sequence exports, role/action test matrix, hosted SQL receipts and versioned bucket manifest. Each output records the baseline release version, manifest SHA-256 and tool SHA-256. Gate decisions require the reviewed source and appropriate independent execution evidence.

## Decide the scope of a change

1. Inspect the path's direct dependencies and inverse callers. The TypeScript scanner follows repository imports and re-exports, static or uniquely matched API calls and local Edge invocations. Known RPC literals, assigned variable candidates, relational names, Storage contract modules and configuration names are shown separately. A literal value found in a variable assignment remains a possible target. SQL changes also return possible consumers referencing their routine or relation names.
2. Read `scope`, `projectImpact` and `review`. A company-specific SQL directory names a target candidate. A matching explicit project ref and the known installation registry must still be reviewed. A shared destination migration has no default target. Central Auth and AL business can share one physical project. A Central RPC touching another company's legacy namespace stays associated with that verified physical project until its actual backend path establishes the terminal store. A fixed-company website surface is evidence of user scope. It cannot establish the database destination.
3. Use `--base` for class/style-only changes in TSX. The exemption covers literal intrinsic HTML attributes and static style objects with unchanged source elsewhere. A layout containing new fetch logic, authorization, event handlers, data calls, or computed behaviour receives normal application review. A pure stylesheet, font, image, or isolated static class change does not call for a database migration. A non-SQL source change also emits no migration.
4. Review ambiguous imports, dynamic RPC, identifier construction, unresolved HTTP calls, runtime-only keys and source paths. Compare direct dependencies with the dated module hints and underlying SQL; inspect source and destination separately. A missing, renamed or previously untracked entry has an explicit review state. Overlapping RPC/table names across schemas are candidates, including historic foreign keys and trigger names. Every output keeps automatic apply empty.
5. Use each company's `projectGates` plus the preserved role/action cases to check current company, actor, role, record ownership, stale/retried writes, destination read-back, and denied cross-company or revoked access as appropriate. Storage routes add actual byte upload/finalization/signed/revoked checks. Financial routes add currency, ledger and approval reconciliation. Public/API, workers and Edge add trusted tenant routing, replay and outbound side-effect controls. A candidate test case or observed bucket definition does not grant a role or certify a working flow.

## Check release drift

`drift` hashes scoped SQL against recorded hosted receipts and the two repository release manifests. It verifies the versioned bucket manifest. Changed or missing recorded artifacts return exit 2. A local SQL file without a captured receipt is reported as a separate pending evidence item. Its presence does not establish that the migration should run or that it is absent from production.

`--catalog DIRECTORY` also checks independently exported `verified-projects.json` and the four `<company>-tables-post.json` arrays using the capture query in `table-catalog.sql`. It compares expected core table/sequence shapes, indexes, constraints, RLS and catalog-reported trigger/policy names. A missing export or added, missing or changed relation requires review. Ambient routines, body/ACL semantics, Storage bytes, row reconciliation, live runtime and authentication need their own checks. Actual provider provenance and the correct timestamp for a fresh export must be established by its operator.

## Update a reviewed baseline

```sh
python3 scripts/company-business-schema/build_impact_baseline.py /private/review/output /private/review/proposed-impact-baseline.json --version YYYY.MM.DD.N
```

This compiler expects the documented November source metadata/receipt directory layout. A later source layout, step name or new trusted project association requires deliberate mapping. Review main and per-company diffs, captured refs, package digests and newly accepted gates before replacing the versioned baseline. Generated website bundles, minified vendor libraries, dependencies, hidden/private files, and upstream provider consoles are outside the scan. Database-internal dynamic dispatch, webhook subscriptions, external schedules and external resources require separately sourced evidence.

## Freeze and verify a source candidate

Use Python 3.11 or newer. Save the candidate manifest outside the repository.

```sh
python3 scripts/company-business-schema/release_manifest.py > /private/review/source-candidate.json
python3 scripts/company-business-schema/release_manifest.py --verify /private/review/source-candidate.json --expect-sha256 "$APPROVED_CANDIDATE_SHA256"
node --test tests/security/company-release-manifest.test.mjs
```

The generator fingerprints the website source, root build and hosting configs, lockfiles, served code and assets, versioned SQL, Edge Functions, scripts and fixtures in the current working tree. It includes pending repository changes and computes independent hashes for each group. The combined SHA-256 covers the exact file list, group, path, size, executable flag and content SHA-256 in canonical compact UTF-8 JSON under format `probashlink-source-candidate/v1`. Times, absolute paths and the Git branch do not affect the digest. Repeat verification after contributors finish and at submission.

Customer document areas and PDF material, distributed packages, native sources, runtime stores, environment and signing material are outside this source scope. Source-scope symlinks and unrecognized file types require review. The manifest contains file metadata and digests. A matching candidate digest checks source identity. Project-bound hosting receipts, authenticated acceptance, runtime environment and deployed artifacts have their own evidence.
