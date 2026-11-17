# Change17 — Remove AL Assignment Health chat placement

9 November 2026. User selected REMOVE only AL Assignment Health button and embedded panel.

ChatWorkspace.tsx mounts ChatAssignmentHealth only for an admin and an existing company adapter assignmentHealth loader. AL no-adapter branch no longer mounts it, so its AL health fetch is not reachable through this placement. Other-company adapter behavior remains. Shared component/import, /api/live-chat?view=health, underlying assignment logic/counters/alerts and Master reports retained. No backend/database/AI edits or business data deletion.

Local implementation only. No tests/lint/typecheck/build/browser validation or deployment. Approved17, published10, pending7 (changes11–17). Recovery: before-change-17/src/components/live-chat/ChatWorkspace.tsx and remove-al-assignment-health.patch.

Consequence of prior removals: AL nonadmin More filters now has no contents; admins retain Staff filter. Follow-up proposal prepared to simplify this entry rather than silently changing its access/visibility under this approval.
