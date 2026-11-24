<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Owner-approved development and production workflow

- Make all PROBASH LINK frontend, backend, dashboard, database and deployment source changes in the verified VS Code repository at `/Users/miraj/probashlink`. Check the open folder, Git root and origin when workspace identity is uncertain. Another checkout requires explicit owner direction.
- Reuse the project's running development server. If it is stopped, run `npm run dev` from this root in VS Code's integrated terminal. Preview at `http://localhost:3000/admin?view=companies&scope=all`, run focused tests and review the diff before committing.
- The production repository is `https://github.com/PROBASH-LINK/probashlink.git`. Before a release, compare the reviewed changes with current GitHub `main`, account for local untracked files and unrelated edits, and run the required production checks. Preserve agency isolation, Supabase permissions and production data.
- A sync or local preview stays local. For production, verify the rollback deployment, obtain explicit release authorization and integrate the reviewed commit into GitHub `main` through a pull request. Production database migrations need separate approval. Let the existing Vercel Git integration build project `probashlink/probashlink`. Verify the deployment commit and checks, then promote that release to `probashlink.com` and verify the domain. The production environment currently requires manual domain promotion.

## Primary development baseline

- Develop from the current consolidated branch in `/Users/miraj/probashlink`. At this synchronization the branch is `codex/consolidated-development`. Check the Git root, branch, current handoff and ancestry before starting another Sprint.
- When an isolated worktree is needed, start it at the current consolidated commit. Commit the verified result and integrate it into the primary development branch after checking for local file collisions. Keep recovery references and previous worktrees.
- Run the affected regression tests and verify `npm run dev` from the primary workspace on port 3000 before handing off a Sprint. Local development uses the read-only loopback connection; dashboard authorization stays enabled. Verify write flows with disposable local fixtures.
- GitHub main, hosted migrations and production deployments follow their separate release approvals.

## User-requested release worklist workflow

For this AL ISLAH registration/medical-payment workstream, the canonical release queue is `/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/MEDICAL-PAYMENT-WORKLIST.md`. Read it when continuing relevant work.

- Automatically add every new change that needs a later production release to that worklist; the user must not have to remind the agent.
- Keep its implementation, preview/test, migration/configuration, blocker, and deployed status accurate. Do not mark a preview or a simulated send as live delivery.
- The current preview-only hold remains active. Do not deploy each completed item separately.
- When the user explicitly says to go live, verify and publish all accumulated approved, ready items together in one release, including earlier items. Do not repeat routine release permission requests already covered by that instruction.
- Resolve blockers before publication; surface any material unresolved dependency instead of silently skipping an item or claiming it is complete.
- After publication, record the actual production verification and any remaining delivery/role checks in the worklist.

## Shared handoff between ChatGPT (Codex) and Claude

The owner alternates between ChatGPT (Codex) and Claude. The shared rules and the shared session log live in ChatGPT's workspace, not in this checkout:

- Rules: `/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/AGENTS.md`
- Session log (read first, update last): `/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/SHARED-HANDOFF.md`
- Detailed worklist: `/Users/miraj/Documents/ChatGPT/NEW/AL ISLAH WEB PROJECT/MEDICAL-PAYMENT-WORKLIST.md`

When the owner says only "continue from ChatGPT's last work" (Bengali: "chatgpt এর শেষ কাজ থেকে কাজ শুরু করো"), follow the start steps in those rules. Owner's rule (19 November 2026): all PROBASH LINK code updates go into this checkout, `/Users/miraj/probashlink`. Do not change code in that workspace's `releases/` checkouts or in other worktrees. The primary development handoff is `handoff/primary-development/README.md`. The 19 November closeout is in `handoff/closeout-20261119/README.md`. `AI-HANDOFF.md` in this checkout describes the 9 November export only.

## Permanent rule — Dynamic multi-agent orchestration

The primary Codex agent may autonomously create, select, delegate to, coordinate, reuse and retire specialized subagents whenever doing so materially improves execution speed, quality, security or reliability. This rule applies to every current and future Probash Link Sprint, integration task, test and authorized release preparation.

1. Size each team for the job, without a fixed three-subagent cap.
2. Choose the number of concurrent agents according to task complexity, dependencies and available runtime capacity. A straightforward task may stay with the primary agent.
3. Run independent assignments in parallel. Sequence dependent work so the next agent receives verified inputs.
4. Create specialized agents when needed for architecture, frontend, backend, database, security, integration, testing, browser verification, DevOps, performance or code review.
5. Choose any other specialization the task requires.
6. Give each agent a clear scope, the files it owns or a read-only assignment, acceptance criteria and expected deliverables.
7. Assign a single writer to each shared file, migration or configuration change at a time. Coordinate handoffs before transferring ownership.
8. Reuse an agent with relevant context. Release completed agents through the controls available in the current runtime so capacity can serve the remaining work.
9. The primary agent reviews each deliverable, resolves integration issues and verifies the combined result.
10. When selecting or adjusting concurrency, inspect the installed Codex version, its supported multi-agent settings and the current runtime capacity. Use only configuration keys supported by that installation, and adjust a limit when the workload warrants it.
11. Weigh execution time, token usage, cost and quality. Delegate when the benefit justifies the coordination overhead.
12. Every subagent inherits the same security, sandbox, approval and production restrictions. The primary agent keeps all delegated work within the owner's authorization.
13. Integrate verified Sprint updates into the primary VS Code project at `/Users/miraj/probashlink`.
14. Verify that the consolidated project runs with `npm run dev` from that checkout. When its server is already running, verify the listener's working directory and exercise the relevant local routes.
15. Report the subagents used, their responsibilities, completed work, integration and verification results, and any unresolved blockers.

**Finish → Verify → Stop for Owner Instruction.**

## Multi-developer synchronization for Batch 03 and later

Fetch the latest shared branches before starting implementation. Before every release, record the current main commit, open release PR head, live domain assignment and actual deployment source. Compare these with the primary project and account for local-only files. Recover any missing live implementation from its original source.

Preserve each developer's verified work. Resolve overlaps by checking functionality, authorization, agency isolation and compatibility, and exercise both implementations with regression tests. Document the evidence for a superseded change. Never force-push a shared branch, silently discard a developer's implementation or publish stale local code over newer functionality.

Integrate verified source into the authoritative primary project and use a reviewed GitHub pull request for shared production changes. Recheck main and live immediately before release. If either has moved, reconcile the new work and retest the affected candidate. After promotion, verify the actual deployed source and domain against the accepted commit and tree, and record source parity in the shared handoff.

## Platform branding

Use **PROBASH LINK** for the platform’s English brand and **Probash Link - প্রবাস লিঙ্ক** when displaying both languages. Keep the issuing agency’s legal name on its own business records and receipts.
