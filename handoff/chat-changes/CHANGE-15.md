# Change15 — Remove AL Closed inbox button

9 November 2026. User selected REMOVE only AL More filters Closed button.

ChatWorkspace.tsx now renders the Unassigned/Follow-up/Closed button row only for other-company workspace adapters. This preserves their existing admin/nonadmin controls and omits the now-empty AL row after changes13–15. Shared inbox state/query/matchesInbox, saved Closed stages, messages/history, All/search and separate lead workflows remain. No backend/database/AI changes or business data deletion.

Local implementation only. No tests/lint/typecheck/build/browser validation or deployment. Approved15, published10, pending5 (changes11–15). Recovery: before-change-15/src/components/live-chat/ChatWorkspace.tsx and remove-al-closed-filter.patch.
