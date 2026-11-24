# Production promotion

The release operator owns the traffic switch for `probashlink.com`. The owner authorizes the exact candidate after staging acceptance. Keep approval and signed-in test evidence in the private release journal. The release verifier reads Vercel and Git and exits with status 1 on a failed check.

## Before staging

1. Confirm the owner-approved merge scope, GitHub repository, current `main`, the reviewed commit and Git tree. Record the live alias and the current READY Production deployment as rollback evidence. Confirm the API domain still points to Central.
2. Check the team's actual production deployment and alias permissions, active operator sessions, scripts, integrations and release jobs. Record the single designated operator and the controls in effect for all competing writers. Keep the release on hold while another session or automation can independently switch traffic. Vercel team Owners and Members have promotion access. Deployment Checks also expose Force Promote to an authorized user. [Vercel roles](https://vercel.com/docs/rbac/access-roles) · [Deployment Checks](https://vercel.com/docs/deployment-checks).
3. Keep the existing GitHub integration and manual custom-domain assignment. Build the approved `main` revision against the Production environment without assigning the canonical domain. Verify the candidate's provider-generated Git provenance and READY state, project and team IDs, upload/source provenance and production bindings. Check candidate aliases, the active project target and the canonical domain before opening staging.

## Signed-in acceptance and final authorization

The application verifier uses a legitimate account on the candidate's immutable Vercel URL. Save a redacted UTF-8 JSON receipt with these fields.

| Field | Required value |
|---|---|
| `kind`, `environment` | `signed-in-staging`, `production` |
| `projectId`, `deploymentId`, `origin` | Official project ID, candidate deployment ID and its exact HTTPS deployment origin |
| `commit`, `tree` | Full reviewed 40-character Git object IDs |
| `completedAt` | UTC completion time ending in Z |
| `checks` | One entry for each pre-agreed staging check. Each has a unique `name`, `result` of `pass` and positive integer `verified` count. Keep the underlying per-check evidence alongside the receipt. |

Record any canonical-host-only check, the reason, its signed baseline result and its post-cutover pass condition as a separate dependency. A required staging check must have an actual staging result before the verifier releases it.

The owner reviews the evidence and authorizes the following exact JSON bytes by SHA-256 through the trusted release channel. Store the owner's message with the digest. Each release uses its own approval window.

| Field | Required value |
|---|---|
| `action`, `environment`, `domain` | `promote`, `production`, `probashlink.com` |
| `projectId`, `deploymentId`, `rollbackId` | Official project, immutable candidate, previous READY deployment |
| `commit`, `tree`, `operatorId` | Reviewed Git revision and tree and the designated Vercel operator's user ID |
| `requiredChecks` | List of the unique check names agreed for this release |
| `acceptanceSha256` | SHA-256 of the exact signed-in receipt bytes |
| `approvedAt`, `expiresAt` | Start and end of the owner's authorization, UTC timestamps ending in Z |

## Cutover and rollback

Run the following from the primary Git repository using the existing authorized operator session. Supply `VERCEL_TOKEN` to the process through the approved session or secret store. Use the digest in the owner's message.

```sh
node scripts/release/phase03-promotion-gate.mjs "$APPROVAL_FILE" "$OWNER_SHA256" "$STAGING_RECEIPT" "$OPERATOR_ID"
```

Immediately before the single authorized cutover, require a successful preflight and reconfirm exclusive access. The preflight reads the operator's provider identity, both deployments, the canonical alias, candidate aliases, production target and project settings. It also rejects a canonical alias reassignment during staging, including a change subsequently reversed. Only GitHub-built Production candidates from this repository's main branch qualify.

Use the owner-approved provider action for the expected alias set. Verify the current project target, canonical deployment ID, READY status, redirects, public auth origin and Central API DNS. Complete the signed public-domain checks specified in the approval. Record UTC start/end, immutable deployment IDs, source identities, audit event IDs and the outcome.

On a failed postcondition stop further changes. If the owner has authorized the rollback, first confirm the current alias still belongs to this candidate, the approved previous deployment is READY, and the set of affected domains matches the rollback plan. Restore and verify only the approved targets. Preserve all other teams, routes, settings and business records.

The verifier never publishes and never changes access. Its successful output describes one preflight snapshot. An existing owner session, independent integration or competing writer can act outside it. The hosted operator-access controls and observation of the final switch determine whether the release window is protected.

Run the offline regressions with `node --test scripts/release/phase03-promotion-gate.test.mjs`.
