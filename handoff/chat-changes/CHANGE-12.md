# Change12 — Remove AL Channel dropdown

9 November 2026. User explicitly selected REMOVE only AL More filters Channel list.

ChatWorkspace.tsx now renders the Channel label/select only for other-company workspace adapters. AL no longer exposes WhatsApp/Messenger/Website channel selection there. Other-company options are retained. Shared channel state, chooseChannel, inbox query/paging, reset controls, staff navigation, provider integrations, incoming webhooks, ownership and message delivery remain. No API/database/AI changes or business data deletion.

Local source edit only. No tests/lint/typecheck/build/browser validation or deployment per user instruction. Published changes01–10; local pending changes11–12 (2).

Recovery: before-change-12/src/components/live-chat/ChatWorkspace.tsx and remove-al-channel-filter.patch. Restore only this diff when subsequent changes exist.
