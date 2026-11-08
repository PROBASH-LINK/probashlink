# Change16 — Remove AL More filters count caption

9 November 2026. User selected REMOVE only AL Accessible chats / Unread chats / Unassigned / Due caption.

ChatWorkspace.tsx renders the existing paged/nonpaged caption only when a company workspace adapter exists. AL omits it; other companies retain it. Per-conversation unread badges, top Unread count, pagination counts, Assignment Health, backend counters and shared query/cache logic are retained. No backend/database/AI changes.

Local implementation only; no tests/lint/typecheck/build/browser validation or deployment. Approved16, published10, pending6 (changes11–16). Recovery: before-change-16/src/components/live-chat/ChatWorkspace.tsx and remove-al-summary-caption.patch.
