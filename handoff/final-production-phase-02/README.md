# Phase 02 production migration handoff

The source of the reviewed SQL and recovery actions is the [Phase 01 operator package](../../scripts/phase01-migration/README.md). The operator stores the actual application order, provider-assigned versions, catalog receipts and acceptance result in the private handoff under `output/final-production-phase-02-20261124/RESULT.md`. Read its `EXECUTION.jsonl` together with the current provider migration history before scheduling further work.

For the independent Finance reader, match the [original forward SQL](../../supabase/reviewed-auth/master-finance-sprint-02/central-finance-read.sql) and [targeted reversal](../../supabase/reviewed-auth/master-finance-sprint-02/central-finance-read.rollback.sql) to the owner-approved digests. The Phase 01 renderer adds transaction checks with separately pinned bytes.

For a numbered Sprint step, compare its original version and name with the hosted ledger, confirm that the single-file dry run selects exactly the intended reviewed payload, and verify its postflight before opening the next step. For a native compatibility step, record the assigned version and SQL digest against its manifest ID. An interrupted response requires readback of both the catalog and the ledger before the operator decides whether to retry. The current prefix determines the appropriate recovery action.

The final RPC inventory is [recorded per function](../batch-02-sprint-19/rpc-contracts.json). Use the private catalog report to distinguish a final definition from one appropriate to an intermediate prefix. Phase 03 covers real identity mapping, assignment and private-document readiness. Phase 04 covers application release and promotion. Real-user production acceptance follows the approved release.
