# Change18 — Simplify AL More filters entry

9 November 2026. User approved the NEXT-DECISION-FILTER-ENTRY.md proposal.

ChatWorkspace.tsx, AL no-adapter branch (`!workspace`) only:
- More filters opener renders only for admins; AL nonadmin no longer sees an empty opener/panel. AL admin opener is labelled "Staff filter".
- Filter panel renders only when there is content (company adapter, or admin).
- Settings shortcut hidden for AL nonadmin; AL admin sees "Staff filter · Filter chats by assigned staff".

Preserved: All/Unread/My chats, admin Staff dropdown and its staff query/reset, active-filter chip, backend, other-company presentation (labels and contents unchanged). No editor/assignment authority added.

Local implementation only. No tests/lint/typecheck/build/browser validation or deployment. Pending8 (changes11–18). Recovery: reverse simplify-al-filter-entry.patch.
