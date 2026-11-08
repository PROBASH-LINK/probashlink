# Start here — instructions for the next AI

The user wants work continued from this exact snapshot. Preserve the approved AL-only scope and other-company behavior.

## Current chat queue

Previously published changes01–10 removed approved duplicate/details/assignment/AI UI controls and simplified media/avatar presentation. New LOCAL changes11–17 remove only AL More filters: (11) Refresh, (12) Channel dropdown, (13) Unassigned, (14) Follow-up, (15) Closed, (16) count caption, (17) Assignment Health entry/panel. Staff inbox filter, New chat, Notifications, All and Unread were explicitly kept. Published10, pending7. Do not confuse missing UI with retired backend integrations.

The remaining AL More filters panel is empty for nonadmins; admins have Staff filter. A proposal to simplify this entry and its Settings shortcut has been sent, but NOT approved. Do not implement it without that decision.

One feature -> one user decision -> one scoped change. User currently forbids tests/lint/typecheck/build during individual changes. Do not deploy this snapshot automatically. Release only after the user's live instruction, keeping all approved pending changes together. Do not send real messages/calls or make test business writes.

## Processing / Workflow

The base production includes processing-only OKALA passports, verified Visa flow, manual external Manpower without the normal paid-over-50000 condition, EC PDF/Done flow, and archived unissued-passport reentry. Registered passenger paid-over-50000 behavior remains. Medical validity remains two stages58+28 days; saved empty per-visa price can be entered once. Preserve company/role/country boundaries and accounting data.

Migration20261108150804 okala_processing_only_passports is already applied to the live project. Included SQL filename20261108145544 is the prepared local timestamp, NOT a new pending migration. Do not apply either it or a separate archived-reentry prerequisite again. It requires an existing guarded baseline and does not create a fresh project.

Before making additional edits, read AGENTS.md and relevant bundled Next docs after npm ci. Historical parent-checkout worklist references in AGENTS.md are not portable; use handoff/RELEASE-WORKLIST.md in this export and keep it updated here. Existing source configuration was preserved. No credentials are included; ask the user to configure required secrets privately.
