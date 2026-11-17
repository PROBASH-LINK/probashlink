# Change21 — AL hold/release voice recording

9 November 2026. User KEEP voice but explicitly requested release-to-send without Pause/Resume or listen-before-send. This supersedes the prior default-mode proposal.

VoiceRecorder has optional releaseOnly=false. ChatWorkspace enables it only for AL (!workspace); other company recorder mode remains default. AL uses hold/release for touch and mouse; quick tap no longer starts hands-free. Up-swipe lock, Pause/Resume, review and separate recorder Send controls are omitted in AL mode. Left-swipe/delete/Escape can cancel. Keyboard Space/Enter hold/release is handled via recorder keydown and window keyup, with global blur/visibility interruption cancellation. Pending permission released early cancels; late callback generation safeguards remain. Very short/disabled pointer recordings cancel rather than preview.

At120s AL pauses capture/clock and disables mic tracks, awaiting user release to send at most the captured segment. Duration limit itself does not send. Microphone loss/pointer interruption/tab hiding cancels AL instead of review. Onstop without explicit send intention does not enter preview in AL. Existing ordinary-owner-scoped voice normalization/delivery and failure/uncertain retry handling are retained. Delivery remains conditional on account/channel/network/provider acceptance. No claim of actual delivery.

No real microphone, audio generation/upload/send, browser, tests/lint/typecheck/build or deployment. Local source only, behavior not runtime verified. Approved21, published10, pending11 (changes11–21). Snapshot before-change-21/; simplify-al-voice-release-send.patch.
