# Change22 — Remove AL composer Emoji button/picker

9 November 2026. User selected REMOVE — "শুধু AL ISLAH-এর এই Emoji বোতাম-পিকার সরাও" (decision made in the ChatGPT thread after v5; implemented in Claude Code).

ChatWorkspace.tsx renders the composer Emoji button and the emoji picker only when a company adapter (`workspace`) exists. AL no-adapter branch shows neither. Message Reaction (👍/❤️) is separate and was KEEP — unchanged. Typing emoji with the device keyboard still works. Other companies keep the button/picker. Leftover emojiOpen state/handlers are harmless and left in place to keep the change minimal.

Local source only. No tests/lint/typecheck/build/deployment. Pending12 (changes11–22). Recovery: reverse remove-al-composer-emoji.patch.
