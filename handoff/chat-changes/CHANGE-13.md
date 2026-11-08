# Change13 — Remove AL Unassigned inbox button

9 November 2026. User selected REMOVE only AL More filters Unassigned button.

ChatWorkspace.tsx now includes this control only when both workspace adapter and admin actor exist. Other-company admin behavior retained. AL unassigned chats remain in All and search. Shared inbox query/matchesInbox, unassigned counters, ownership, routing and automatic assignment remain. No backend/database/AI changes.

Local implementation only; no tests/lint/typecheck/build/browser/deployment. Total approved13, previously published10, new pending3. Recovery: before-change-13/src/components/live-chat/ChatWorkspace.tsx; remove-al-unassigned-filter.patch.
