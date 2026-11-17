# Current export release queue

Published base: dpl_4e3T7gDf5QBAM2NKtsXe5NE276Dy. New pending:12, changes11–22 (22 = remove AL composer Emoji button/picker, see CHANGE-22.md). No test/build/deployment for those changes. Read AI-HANDOFF.md and per-change notes. Current request authorizes producing a source ZIP, not publication or database changes.

Local preview-only additions (Claude Code, no production effect):
- Preview-only (no production effect): AL ISLAH added to /upgrade-preview/company-receipts demo (`?company=alislah`), sample data, read-only. Visible only in isolated local preview mode.
- Preview-only prototype: /upgrade-preview/al-accounts — AL accounts, receipt→account balance, day-close sweep to mother account, Owner clearance. Decisions (9 Nov): balance added on receipt creation; no receipt approve/reject step; Owner (verified master owner) clears; all sub-accounts must be zero before submit; AL only; replaces daily-settlement. Account Manager = new per-staff designation (Admin + flag) — needs DB/schema design before real implementation. Status: demo only, no DB, not published.
