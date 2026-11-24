# Primary local development

Open `/Users/miraj/probashlink` in VS Code. The integrated development branch is `codex/consolidated-development`. It includes both Batch 01 Sprint 01–10 (`6270e1c3`) and Batch 02 Sprint 11–16 (`e72b3012`) through the two-parent merge `6cdb116a`. The published five-agency demo release and the GitHub main revision `c61c4246` are ancestors.

## Phase 04 release candidate · 24 November 2026

Draft PR #20 contains the reviewed Batch release at `26d5bbbe0c04000213bf25a6f14caa61dbfef7b4`, tree `45a149efc8ad7b78fa65d566239ec9c0a3913f2c`. The primary workspace contains the same application changes and keeps its local development configuration. Authenticated private-document downloads and historical PDF detection are implemented. The source-only draft remains separate from the current Finance website.

Staging depends on verified release-operator control. Web credential containment, scoped role and document acceptance, and release of the confirmed Finance currency attestation remain open. The private Phase 04 handoff and Phase 05 acceptance package are in the shared project workspace under `output/final-production-phase-04-20261124/`.

## Production security checkpoint · 24 November 2026

The four remaining Central document buckets now have private visibility and restrictive object policies. All six bucket flags agree between the Storage API and the database. The existing 1,793 object metadata rows and 2,666 associations matched their before-change fingerprints. The owner accepted a temporary interruption to legacy upload, attachment preview and print workflows. Keep the buckets private as compatible workflows return.

The withdrawal-proof schema is installed. Its registry is empty, with eight routine definitions and three authenticated entry points verified. Central `ai-channel` v19 contains the reviewed official-channel guards. The previous outbound fallback is removed. Case-level acceptance for withdrawal uploads, web-client credential containment and Vercel single-operator staging remain pending.

The Batch branch and Draft PR #20 include the same outbound security guards. The emergency v19 deployment has a separately pinned 40-file source package in the private evidence. The Vercel canonical domain continues to serve the existing Finance deployment. Draft PR #20 is open. The private shared workspace contains the Phase 03 results, acceptance checklist and next release steps under `output/final-production-phase-03-master-20261124/`.

## Central Storage checkpoint on 24 November 2026

At 12:26 Asia/Dhaka the owner-approved Phase 03 Options B and H-remote took effect for `remote_docs`. The gateway requires a verified organization for the native Remote Staff record before issuing a new signed URL. At verification, none of the 350 documents met that condition. The Storage API and database both reported the bucket private. A restrictive policy covers all direct object operations for `anon` and `authenticated`. Legacy Remote Staff document reads and uploads are suspended.

The 350 object metadata rows, 350 record associations and 117 linked Remote Staff records matched their pre-change fingerprints. Across the six reviewed buckets, 1,793 object metadata entries and 2,666 associations matched. Four other buckets were public and held 1,441 objects. Previously cached or downloaded copies have separate lifetimes.

The private shared workspace holds the operator receipt at `output/final-production-phase-03-security-completion-20261124/storage/b-h-remote/receipt.json` and the five-phase acceptance record at `output/final-production-phase-03-security-completion-20261124/CHECKLIST.md`. Phase 03 remains partial. Resume Remote Staff document service only with verified ownership and a reviewed private reader and writer. Restoring public visibility requires a separate owner decision. Phase 04 awaits owner instruction.

## Start the project

With the locked dependencies installed, run `npm run dev` in the primary project terminal. Open `http://localhost:3000`. To restore dependencies from this checkout's lockfile use `npm ci`. The verified setup uses macOS, Node 24.12.0, npm 11.6.2 and Next 16.4.6.

The local Next process is restricted to loopback. Its relay on `127.0.0.1:54328` reads the configured public Supabase origin and publishable or anon key. Authentication and authorized reads use the caller's identity. Application mutations, provider messaging, privileged credentials and background jobs are disabled on this server. Stop it with Ctrl+C in its terminal. The source-managed worker in `public/sw.js` caches the listed public brand assets for installed production clients.

## Verify a change

Test changes involving business writes against a disposable local database with synthetic fixtures. Verify the affected routes and normal login from the primary checkout. Privileged dashboards require the corresponding current membership and installed database functions. The rollout of hosted Sprint 11–16 functions requires a separate database review and approval. Keep hosted and synthetic acceptance evidence separate.

For each authorized Sprint, branch from the current consolidated tip, verify, commit, check for file collisions and integrate into this primary checkout. Keep previous worktrees and recovery references. The pre-synchronization primary commit is retained at `codex/recovery-primary-before-sync-20261124`. See the shared project handoff for the private backup and validation evidence.
