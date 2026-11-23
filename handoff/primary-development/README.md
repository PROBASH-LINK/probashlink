# Primary local development

Open `/Users/miraj/probashlink` in VS Code. The integrated development branch is `codex/consolidated-development`. It includes both Batch 01 Sprint 01–10 (`6270e1c3`) and Batch 02 Sprint 11–16 (`e72b3012`) through the two-parent merge `6cdb116a`. The published five-agency demo release and the GitHub main revision `c61c4246` are ancestors.

## Start the project

With the locked dependencies installed, run `npm run dev` in the primary project terminal. Open `http://localhost:3000`. To restore dependencies from this checkout's lockfile use `npm ci`. The verified setup uses macOS, Node 24.12.0, npm 11.6.2 and Next 16.4.6.

The local Next process is restricted to loopback. Its relay on `127.0.0.1:54328` reads the configured public Supabase origin and publishable or anon key. Authentication and authorized reads use the caller's identity. Application mutations, provider messaging, privileged credentials and background jobs are disabled on this server. Stop it with Ctrl+C in its terminal. The source-managed worker in `public/sw.js` caches the listed public brand assets for installed production clients.

## Verify a change

Test changes involving business writes against a disposable local database with synthetic fixtures. Verify the affected routes and normal login from the primary checkout. Privileged dashboards require the corresponding current membership and installed database functions. The rollout of hosted Sprint 11–16 functions requires a separate database review and approval. Keep hosted and synthetic acceptance evidence separate.

For each authorized Sprint, branch from the current consolidated tip, verify, commit, check for file collisions and integrate into this primary checkout. Keep previous worktrees and recovery references. The pre-synchronization primary commit is retained at `codex/recovery-primary-before-sync-20261124`. See the shared project handoff for the private backup and validation evidence.
