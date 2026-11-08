# Change11 — AL ISLAH manual inbox Refresh removal

9 November 2026. User explicitly selected REMOVE only AL More filters Refresh button.

Implemented locally in ChatWorkspace.tsx: settings row renders only for other-company workspace adapters. AL has no adapter, so neither Refresh nor an empty row remains. Other-company Refresh and Theme retain their existing rendering. Shared fetchConversations, refresh scheduler, realtime subscription, reconnect, paging, initial load and error Retry remain. Shared RefreshCw import and styles remain used by other-company controls. No backend/database/AI removal or business record changes.

No tests, lint, typecheck, build, browser validation or deployment. This is an implemented source edit, not runtime verification. Changes01–10 previously published; change11 is the only new pending cleanup publication.

Recovery: before-change-11/src/components/live-chat/ChatWorkspace.tsx and remove-al-refresh.patch. Do not overwrite later changes when restoring.
