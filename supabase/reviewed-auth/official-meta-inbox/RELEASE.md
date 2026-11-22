# Official Meta Staff Inbox release candidate

The WhatsApp candidate uses owner-side App `1712145657110928`, WABA `1124770890155238` and Phone `1495328603655136`. See [activation order and asset mapping](ACTIVATION.md).

Preview disables live channel UI and attachment proxying. The receive-only rollout keeps both Staff queue RPCs revoked and the composer hidden. Use the isolated fixture for dispatch tests and follow the activation checklist before any production write.

1. Rehearse migrations 20261121204909, 20261121205756 and 20261121214348 in order. Verify isolated Supabase Auth, ownership, Realtime, scheduler and rollback.
2. Verify App–WABA grant and Cloud API eligibility for WhatsApp, Page grant and pages_messaging for Messenger, feed/comment permissions for comments, and Calling settings for inbound calls. Outbound calling remains disabled. Keep the Bengali utility template in draft until approved.
3. After separate approval, apply migrations, provision explicit bindings and configure server-side Meta, webhook and worker secrets. Set `OFFICIAL_META_ENABLED_CHANNELS` in Vercel and Edge to the approved subset of `whatsapp,messenger,comment,call`. Empty disables all channels. Use the applicable switches: `OFFICIAL_META_INBOX_ENABLED`, `OFFICIAL_META_INGRESS_ENABLED`, `OFFICIAL_META_SEND_ENABLED` and `OFFICIAL_META_INTERACTIONS_ENABLED`. Set `OFFICIAL_META_STAFF_ORIGIN` to the exact approved Staff origin for browser interaction requests. Approve webhook subscriptions and scheduler independently.
4. Roll back by disabling affected channels and transport switches, pausing the scheduler with dispatch-unschedule.sql and restoring Vercel deployment `dpl_9KqwYeGYq2QRhhNnMa4Tq61BX1KE`. Preserve audits and review uncertain sends before replay. Any SQL rollback requires separate approval and runs in reverse order. Legacy sender 1316430438228100 and retired routes are outside this release.
