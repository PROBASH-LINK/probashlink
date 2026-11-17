# Change18 — Simplify AL filter entry by role

9 November 2026. User confirmed SIMPLIFY: retain administrator Staff filter; omit empty nonadmin entry/panel and matching Settings shortcut.

ChatWorkspace.tsx conditions the inbox opener, panel and Settings shortcut on a company workspace adapter or admin actor. For AL administrators the opener is labelled Filter by staff and Settings says Staff filter / View chats by assigned staff. Its pressed state reflects opening or a selected Staff filter. Other-company labels and visibility retain their previous behavior. The kept Staff dropdown, existing permissions, All/Unread and shared query/reset/backend logic remain. No new data access or assignment authority.

Local source only. No tests/lint/typecheck/build/browser validation or deployment. Approved18, published10, pending8 (changes11–18). Recovery: before-change-18/src/components/live-chat/ChatWorkspace.tsx and simplify-al-filter-entry.patch.
