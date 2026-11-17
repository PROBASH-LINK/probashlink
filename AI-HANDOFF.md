# Start here — instructions for the next AI

The user wants work continued from this exact snapshot. Preserve the approved AL-only scope and other-company behavior.

## Current chat queue

Previously published changes01–10 removed approved duplicate/details/assignment/AI UI controls and simplified media/avatar presentation. New LOCAL changes11–21 remove only AL More filters: (11) Refresh, (12) Channel dropdown, (13) Unassigned, (14) Follow-up, (15) Closed, (16) count caption, (17) Assignment Health entry/panel. Staff inbox filter, New chat, Notifications, All and Unread were explicitly kept. Published10, pending11. Do not confuse missing UI with retired backend integrations.

Change18 is now approved and implemented locally: AL administrators retain the Staff filter with accurate labels; the empty AL nonadmin filter opener/panel and matching Settings shortcut are omitted. Other companies retain their existing presentation. Change19 removes the AL chat attachment AI assistant entry and its agent-send panel plus local state/handlers/exclusive styles. Automatic AI replies, AI reading, normal text/media sends and shared provider/backend components remain. Change20 removes only AL Camera menu/capture input/panel mount; regular photo/video uploads and other-company capture remain. Document PDF, Photos/videos, Reaction, Location, Search and read-aloud were KEEP decisions. Change21 keeps AL voice but switches to hold/release-only capture: no pause/resume/lock/pre-send review; interrupts cancel;120s pauses until release. Other-company recorder defaults remain. No next feature selected.

One feature -> one user decision -> one scoped change. User currently forbids tests/lint/typecheck/build during individual changes. Do not deploy this snapshot automatically. Release only after the user's live instruction, keeping all approved pending changes together. Do not send real messages/calls or make test business writes.

## Processing / Workflow

The base production includes processing-only OKALA passports, verified Visa flow, manual external Manpower without the normal paid-over-50000 condition, EC PDF/Done flow, and archived unissued-passport reentry. Registered passenger paid-over-50000 behavior remains. Medical validity remains two stages58+28 days; saved empty per-visa price can be entered once. Preserve company/role/country boundaries and accounting data.

Migration20261108150804 okala_processing_only_passports is already applied to the live project. Included SQL filename20261108145544 is the prepared local timestamp, NOT a new pending migration. Do not apply either it or a separate archived-reentry prerequisite again. It requires an existing guarded baseline and does not create a fresh project.

Before making additional edits, read AGENTS.md and relevant bundled Next docs after npm ci. Historical parent-checkout worklist references in AGENTS.md are not portable; use handoff/RELEASE-WORKLIST.md in this export and keep it updated here. Existing source configuration was preserved. No credentials are included; ask the user to configure required secrets privately.
