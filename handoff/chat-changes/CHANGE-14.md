# Change14 — Remove AL Follow-up inbox button

9 November 2026. User selected REMOVE only AL More filters Follow-up button.

ChatWorkspace.tsx renders that button only for other-company workspace adapters. Other companies retain existing behavior. Stored chat work/followup_at timestamps, shared inbox matching/query, due counters and markers, notifications and the separate Lead Follow-ups workspace remain. No backend/database/AI changes or business data deletion.

Local source implementation only. No tests/lint/typecheck/build/browser validation or deployment. Approved14, published10, pending4 (changes11–14). Recovery: before-change-14/src/components/live-chat/ChatWorkspace.tsx and remove-al-followup-filter.patch.
