# Change19 — Remove AL chat AI agent-send entry/panel

9 November 2026. Explicit user REMOVE only AL chat entry/panel.

Removed ChatWorkspace dynamic WhatsAppAgentSend import, AI-composer state/open/close/back/Escape/voice-reset handling, panel render and optional ComposerTools AI wiring. Previous canUseAiMedia was AL-only (!workspace); other company adapters never exposed this panel. Shared ComposerTools now accepts optional onAi and requires it for an AI entry. Shared WhatsAppAgentSend component, AI service/provider/media endpoints and automatic AI systems retained. Removed exclusively used aiComposer/panelClose CSS rules from chat stylesheet.

No auto-reply, AI reading, staff-send pause, ordinary text/media/voice/location delivery or business data changes. No backend/database/AI prompt modification.

Local implementation only: no tests/lint/typecheck/build/browser/sends/deployment. Approved19, published10, pending9. Recovery: before-change-19/ for three modified files; remove-al-ai-send-panel.patch.
