<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## User-requested release worklist workflow

For this AL ISLAH registration/medical-payment workstream, the canonical release queue is `../../MEDICAL-PAYMENT-WORKLIST.md` (relative to this checkout). Read it when continuing relevant work.

- Automatically add every new change that needs a later production release to that worklist; the user must not have to remind the agent.
- Keep its implementation, preview/test, migration/configuration, blocker, and deployed status accurate. Do not mark a preview or a simulated send as live delivery.
- The current preview-only hold remains active. Do not deploy each completed item separately.
- When the user explicitly says to go live, verify and publish all accumulated approved, ready items together in one release, including earlier items. Do not repeat routine release permission requests already covered by that instruction.
- Resolve blockers before publication; surface any material unresolved dependency instead of silently skipping an item or claiming it is complete.
- After publication, record the actual production verification and any remaining delivery/role checks in the worklist.
