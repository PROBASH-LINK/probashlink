<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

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

## Shared handoff between ChatGPT (Codex) and Claude

The owner alternates between ChatGPT (Codex) and Claude. The shared rules and the shared session log live in ChatGPT's workspace, not in this checkout:

- Rules: `/Users/miraj/Documents/ChatGPT/AL ISLAH WEB PROJECT/AGENTS.md`
- Session log (read first, update last): `/Users/miraj/Documents/ChatGPT/AL ISLAH WEB PROJECT/SHARED-HANDOFF.md`
- Detailed worklist: `/Users/miraj/Documents/ChatGPT/AL ISLAH WEB PROJECT/MEDICAL-PAYMENT-WORKLIST.md`

When the owner says only "continue from ChatGPT's last work" (Bengali: "chatgpt এর শেষ কাজ থেকে কাজ শুরু করো"), follow the start steps in those rules. This checkout can be older than the newest `releases/` checkout in that workspace; compare dates before working here. `AI-HANDOFF.md` in this checkout describes the 9 November export only.
