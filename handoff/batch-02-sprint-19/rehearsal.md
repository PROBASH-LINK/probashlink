# Migration rehearsal and recovery boundary

The rehearsal used a new PostgreSQL 17.11 cluster on a randomly named private Unix socket. TCP was disabled. Only synthetic fixtures were loaded. The runner accepts binary and driver paths. It has no database-URL option and does not load project environment files.

## Observed results

| Exercise | Result |
|---|---|
| Fresh Central fixture | The 15 reviewed Sprint 11–18 files ran, byte-for-byte, in manifest order. Synthetic prerequisites were supplied at the relevant stages. All 39 final signatures, return types, security modes, configured search paths and client execute grants were captured from PostgreSQL. |
| Access rollback and reopen | The reviewed transaction closed all 39 authenticated entry points in reverse Sprint order. A second transaction restored the exact functions. Function definitions, the three client role privileges, and the PUBLIC execute privilege matched the initial catalog. |
| Preserved records | Canonical row-set digests matched in 13 fixture tables before closing access, after closure and after reopening. The fixture included 1,740 Sprint 11 audit entries, a posted receipt confirmation, five receipt records, four applicants, an attributable task transition and its history. Empty fixture relations are identified by row count in the result. |
| Existing grant protection | In the populated baseline, the original final two rollback SQL files succeeded. The next transaction refused to remove the Sprint 18 grant ceiling while the key was assigned. PostgreSQL returned `REVIEW_ACTIVE_WORKFLOW_KEYS`. Reapplying the two removed components restored the original function catalog and data fingerprints. |
| Structural clone | In a separate clone of the synthetic database, its fixture Master explicitly removed only the designated test permissions. The 14 historical rollback files and the Sprint 11 access withdrawal ran in reverse order. The 39 entry points were disabled. Receipt and Marketing history remained in their original or protected archive tables. Grant row count remained constant; the older Sprint 14 down removes the later delegated-staff column. |
| Blind reapplication | Replaying untouched Sprint 11 onto the retained foundation failed with SQLSTATE `42710` because the role type already exists. This is an expected incompatibility of the old physical rollback and historical DDL. The tested recovery for a completed release is the reviewed access pair or a verified restore/recovery plan for a structural change. |

The application and database must stay separate in reporting. These tests did not restore any hosted backup, read any real identity or exercise any live receipt, message or Storage object.

## Reproduce

Use the approved local Node lockfile and local PostgreSQL binaries. Set `PROBASH_TEST_PG_BIN` to the directory containing `initdb` and `pg_ctl` and `PROBASH_TEST_PG_CLIENT` to the absolute entry point of the local node-postgres driver. The first command writes synthetic evidence only to the supplied directory. The second runs the independent invariant checks.

```sh
node scripts/sprint19/rehearse.mjs "$SPRINT19_LOCAL_EVIDENCE"
node --test tests/security/sprint19-rehearsal.test.mjs
```

The rehearsal destroys its own temporary cluster on exit. The preserved Sprint branch and approved source files remain in the repository. [Rehearsal evidence](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/batch-02-sprint-19-20261124/rehearsal.json>)
