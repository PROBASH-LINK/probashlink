# Sprint 30 · Local Integration & QA

Application tested at `640da28515246a817366fe9b5e4aadf408623398` / tree `7d2c383f541f95a7c68500e72cb2aae49f21281b`. Compatibility test checkpoint `4a4c28b4132d568c755268438772af8f872436ae` changes one test harness import only. The final synchronized checkout and release gates are recorded in the [acceptance matrix](final-acceptance.md) and [release readiness](release-readiness.md).

## Final integration

Probash Link keeps the existing seven roles and five dashboard types. Scoped Medical Customer, Partner, Manager and Master views share the application. Current test contracts cover Central Finance and Money Receipt, private document review, Workflow/Approval, Audit, Marketing, AI routing and the single Official Meta channel. The local fixtures use SQLite. Five review SQL files exercise PostgreSQL behavior separately. Hosted adapters and provider acceptance are separate gates.

Two concrete outstanding local defects were corrected:

- Medical Operations denies an absent session before opening its fixture directory or store. Read-only Manager and Master session lookup no longer initializes the Operations store. Unauthorized sessions and purpose mismatches have corresponding negative assertions. [Handler](../../src/app/api/medical/operations/route.ts) · [Access test](../../tests/security/medical-operations-access.test.mjs)
- The pre-existing registration test harness did not bind the current shared districts module introduced in Sprint 23. The repaired harness uses the real catalog and keeps the three original assertions: disabled fieldset, unavailable notice, and no submission action. The registration page itself is unchanged. [Test](../../tests/security/sprint19-compatibility.test.mjs)

The three active design documents now describe both camera and gallery as valid Guided Photo sources. The reviewed record still needs the same current-task, revision and independent verification checks. The illustration and provenance do not establish identity or liveness.

## Regression, build and security evidence

| Scope | Actual result |
|---|---|
| Full security, lead routing and marketplace run on integrated application | 1,286 reported cases. 1,278 pass, 1 outer-wrapper error, 7 optional no-fixture skips, 0 cancelled. |
| macOS kernel isolation test run independently | 1/1 pass. The full runner could not start a nested macOS sandbox. |
| Focused final suite | 10/10 pass across Operations, registration compatibility and the two prior Official WhatsApp receipt tests. Node's TypeScript transform is required for the older Deno Edge parameter properties. |
| Native PostgreSQL Medical proposal suite | 26/26 pass, 0 fail, 0 skip. This scoped total is reported separately and overlaps full regression. |
| PostgreSQL composition | 5 reviewed SQL files, 33/33 tables with RLS on, 16 SELECT policies, 0 direct protected client write grants, 25 SECURITY DEFINER routines with fixed search path. Synthetic existing receipt shape unchanged. |
| TypeScript and build | Next.js production build and independent `tsc --noEmit --incremental false` pass. |
| Changed code ESLint and local HTTP | Four changed code/test files pass ESLint, 45/45 local HTTP checks and 28/28 production-mode fixture paths and API methods return 404. |
| Redacted secret and dependency checks | Candidate tracked source scan 0 findings. Final browser build scan 846 text files, 0 findings. Locked dependency audit exited 0 with 0 reported public advisories. |

Optional skips require original historical Operations/Finance writer material, not Batch 03 synthetic PostgreSQL data. No historical Finance Reconciliation or Ledger Day Close work was reopened. Pre-Batch03 supplied receipt tests pass with the same Node transform. The current production source scan flagged three inherited credential-like locations, in historical fixture/test code. Candidate tracked source scan has zero matches for the supported rules. The provider-side state of historical exposed credentials was outside the local evidence. Codex Security's managed diff scan could not resolve the host Git checkout. Defensive source review and local tests were completed independently.

Scope checks cover loopback-only preview, current session and purpose, exact owner and assigned-order authorization, independent financial approval, semantic database relationships and audit. Private objects require short-lived, single-use access with current document revision and assignment checks. Structural/image validation and local quarantine logic do not prove malware clearance. Verified receipt and payment data are synthetic. Real Medical gateway/provider, hosted object policies, approved template and consent bindings must be proven in Gate B.

Medical routing returns a small approved catalogue of responses and authenticated destinations. The classifier routes ambiguous cases to a human and executes no Finance, clinical, partner approval or access-grant tools. Signed mock WhatsApp ingress, constraints, exact order/agency scope, event idempotency and consent/retry behavior were exercised with local fixtures. Actual staff OTP and Production communications remained in their prior scope.

## Browser and controlled local workload

The Sprint 30 Chromium run captured eight role-scoped page states across 320/375/390/768/1024/1440/1920 px, 56/56 layouts, 0 automated axe violations. The Guided Photo retake check passed with the simulated Chromium camera. First preview left the revision unchanged. The approved capture submitted exactly one camera revision, and the gallery action remained available. Prior UI evidence remains 43 states, 301/301 responsive, native WebKit smoke 9/9. Firefox was unavailable. Full assistive-technology conformance remains separate. See [UI handoff](ui-ux-enhancement.md).

Controlled workloads used one local Next dev server and synthetic role-scoped sessions. Six mixed read lanes were warmed before timing. HTTP and JSON decoding are included. Session setup is outside the timings.

| Warm local workload on browser baseline `2d3f3422` | Count/concurrency | p50/p95 | Responses/s | Unexpected failures |
|---|---:|---:|---:|---:|
| Scoped mixed reads, round 1 | 96 / 4 | 16.08 / 86.55 ms | 143.51 | 0 |
| Scoped mixed reads, round 2 | 144 / 8 | 28.37 / 35.34 ms | 272.50 | 0 |
| Paired orders with the same request IDs | 16 / 4 | 22.54 / 26.74 ms | 166.91 | 0 |

The 16 POSTs read back exactly eight independently scoped orders. Replays returned the original result. The final application rechecked the two changed-path browser states at all seven widths, 14/14, with zero automated axe violations. Guest requests returned 401 before opening additional stores. Manager Executive access returned 403 and authorized Manager/Master reads passed. The other six Medical page states and mixed benchmarks use baseline evidence with application-diff proof.

| Exact final Operations-only reads | Count/concurrency | p50/p95 | Responses/s | Unexpected failures |
|---|---:|---:|---:|---:|
| Round 1 | 16 / 4 | 21.72 / 26.56 ms | 164.90 | 0 |
| Round 2 | 24 / 8 | 35.03 / 45.16 ms | 208.97 | 0 |
 See the [Sprint 30 browser and load evidence](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-sprint30-local/browser/>).

Limitations include full owned-order scans and supplemental per-order queries, synchronous SQLite transactions and no sustained multi-agency volume profile. PostgreSQL catalog review identified 19 foreign keys without a full leading unconditional child-side index. Some may already be covered by applicable partial or workload indexes. Evaluate representative query plans and contention before production capacity claims. The local benchmark establishes behavior at these workloads only.

## Source and evidence handoff

Three specialists covered defensive review, PostgreSQL/schema and independent browser/load. The primary agent reviewed the patch, exact build, wider Batch 01/02-compatible regression and final synchronization.

The [local evidence folder](</Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/output/medical-sprint30-local/>) contains raw results and sanitized metadata, screenshots, database and exact source checks. The unchanged source and owner-workspace fingerprints are in the release manifest. Production activation is held at Gates B–E. Batch 04 remains unstarted.
