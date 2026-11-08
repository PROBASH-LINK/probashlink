# Current export release queue

Published base: dpl_4e3T7gDf5QBAM2NKtsXe5NE276Dy. New pending:8, changes11–18. No test/build/deployment for those changes. Read AI-HANDOFF.md and per-change notes. Release only on the user's explicit live instruction, all pending changes together.

- 11–17: AL More filters removals (see CHANGE-11..17.md).
- 18: Simplify AL More filters entry — admin-only "Staff filter", hidden for AL nonadmin (CHANGE-18.md). Status: implemented locally, not verified, not published.
- Preview-only (no production effect): AL ISLAH added to /upgrade-preview/company-receipts demo (`?company=alislah`), sample data, read-only. Visible only in isolated local preview mode.
- Preview-only prototype: /upgrade-preview/al-accounts — AL accounts, receipt→account balance, day-close sweep to mother account, Owner clearance. Decisions (9 Nov): balance added on receipt creation; no receipt approve/reject step; Owner (verified master owner) clears; all sub-accounts must be zero before submit; AL only; replaces daily-settlement. Account Manager = new per-staff designation (Admin + flag) — needs DB/schema design before real implementation. Status: demo only, no DB, not published.
