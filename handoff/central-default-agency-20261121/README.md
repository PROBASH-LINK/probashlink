# Central WhatsApp default agency (MAHMUDA GLOBAL) — work paused

Paused by the owner on 21 November 2026, about 19:30 Asia/Dhaka. The owner resumes it with the word "চালু".
Until then nothing here is to be continued, installed or released.

## Status (00:10 Asia/Dhaka, 22 November 2026)

**Central SQL is installed and active** since 18:04:34 UTC on 21 November (owner approval: SQL install ও activate). The installer is ASCII-only (`U&'…' UESCAPE '!'` literals) because a first attempt rolled back on its own pin check when Bengali text was transmitted. 06 ran at 18:14 UTC: all 12 earlier holds became 10 MAHMUDA inquiries (2 merges), waiting for eligible Staff together with the first live default inquiry (11 waiting at 00:15 Asia/Dhaka). The MAHMUDA SLA rule could not be inserted directly (`changed_by` NOT NULL, Master identity) and must be set in the SLA Rules UI. Not yet approved: the web release of the CHATS alert and the owner test message. Production record: `output/central-default-agency-20261121/RESULT.md`.

## Status (23:55 Asia/Dhaka, 21 November 2026)

The pause is over; the second iteration is complete and tested (routing 26/26, recovery 15/15, alert 2/2, full suite 643/645 with two pre-existing TypeScript-syntax runs). Two adversarial reviews; every confirmed finding fixed or recorded as an owner decision. Nothing is committed, installed or deployed. The exact production scope was presented to the owner. Evidence: `output/central-default-agency-20261121/RESULT.md`. `wip/` holds the template generator (`build.mjs` writes 02/03/05 from the templates with `pins.json`), the pin recorder (`pins.test.mjs`), the test runner (`pgtest.sh`) and the review findings; delete it after the release.

The sections below describe the state at the pause and are kept for history.

## Where things stand

- **Production is unchanged.** No SQL, configuration, permission or deployment change, and no customer message. Central (`qxuxaymcsrjpzjserwzd`) was only read: on 21 November 2026 at 18:18 Asia/Dhaka all 25 hosted function digests matched the reviewed ones, the package was absent, and MAHMUDA GLOBAL had eight receiving Staff. Seven first contacts were being held on the Central lane at that time.
- **Nothing is committed or pushed.** Everything is uncommitted in `/Users/miraj/probashlink`, branch `codex/safe-main-integration-20261121`.
- **Root cause.** A new Central message with no agency selection becomes a held clarification: the assistant asks for country and work, and nobody is assigned until the customer picks from the catalogue or asks for a person. Media, forwarded messages and unmapped ad clicks are held the same way. Nothing re-runs allocation for a waiting inquiry, and no SLA rule exists, so no supervisor alert fires.

## First iteration — in the checkout, tests pass, not releasable

| Part | Files |
| --- | --- |
| SQL package, installs inert | `scripts/lead-routing/central-default-agency/`: `01-preflight` to `06-adopt-earlier-holds`, `verify-live.sql` |
| Tests | `tests/lead-routing/central-default-fixture.mjs`, `central-default-agency.test.mjs` (21/21), `central-default-recovery.test.mjs` (11/11) |
| CHATS alert | `src/lib/live-chat/notification-sound.ts`, `src/components/live-chat/ChatWorkspace.tsx`, `tests/security/central-chat-alert.test.mjs` (2/2) |
| Test harness, additive | `tests/lead-routing/early-native-database.mjs` (optional `encoding`), `hosted-mahmuda-webhook-fixture.mjs` (optional `message` fields) |

Full suite: 631 of 633. The two failures are TypeScript-syntax runs that pass with `node --experimental-transform-types`. `tsc --noEmit` and eslint on the changed files were clean.

An adversarial review then confirmed 34 defects in this iteration (40 findings: 34 confirmed, 3 uncertain, 3 refuted). **They are not fixed in the checkout. Do not install this iteration on Central.** The main ones:

- the site's own WhatsApp message with "No preference" was not routed to the default agency and left the customer in review;
- a catalogue selection sent after a first plain message opened a second lead and blocked Staff replies;
- the recovery batch could be filled by customers it cannot act on;
- another agency named in a short, inflected or Bengali form was not recognised, nor an agency the assistant had recorded;
- the rollback dropped helper functions that a running call may still need;
- the stage trace and the Master monitor returned the provider message id, which embeds the customer's number;
- the override's `adopt` and `dismiss` accepted more than a WhatsApp first contact.

## Second iteration — drafted, never run

`wip/install.template.sql` is the rewritten `02-install.sql` (19 private functions, 2 Master functions, 3 patched hosted functions). It contains the fixes for the points above except the rollback. It has never been executed, so treat every line as untested.

The temporary session folder was cleared when the app quit. The template was rebuilt from the session history and has the same size as before (68,564 bytes). The helper scripts other than `wip/pgtest.sh`, the raw review output and the test logs were not kept and are regenerated when work resumes.

Placeholders still to fill in the template:

| Placeholder | Value |
| --- | --- |
| `@@ALIASES@@` | `(agency, term)` rows: `alislah` — al islah, alislah, আল ইসলাহ; `thawabet` — thawabet, থাওয়াবেত, থাওয়াবেট; `srp` — srp, s r p, এসআরপি, এস আর পি; `ayman` — ayman, আয়মান, আইমান; `mahmuda` — mahmuda, মাহমুদা. Emit Bengali from explicit code points; the hosted `marketplace_handoff_words` normalises with NFKC. |
| `@@NEGATION@@` | the hosted negation cue, copied from `supabase/migrations/20261120113058_marketplace_requested_human_assignment.sql` |
| `@@AGENCY_LINE_BN@@`, `@@NOPREF_BN@@` | `পছন্দের এজেন্সি` and `পছন্দ নির্দিষ্ট করিনি`, as written by `src/components/market/SupportContact.tsx` |
| `@@PRIVATE_PINS@@`, `@@PUBLIC_PINS@@` | `('signature','md5(prosrc)')` rows for the package's own functions, computed on the isolated database |
| `@@LEDGER_CHECKS@@` | the ledger column, RLS and grant checks from the `$post$` block of the current `02-install.sql` |
| `PIN_APP_MARKETPLACE_WHATSAPP`, `PIN_ASSIGN_PENDING`, `PIN_OPERATING_THREADS` | md5 of the three patched hosted definitions, computed on the isolated database |

## Next steps, in order

1. Write a small generator that fills the placeholders and writes `scripts/lead-routing/central-default-agency/02-install.sql`, plus the digest test that computes the pins.
2. Bring the rest of the package in line: `01-preflight` (24 relied-on digests, since `marketplace_handoff_agencies` is no longer used, and a package-present check that does not depend on one signature), `03-postcheck`, `04-activate` (set `adopt_holds_since` only on the first activation), `05-rollback` (keep the private helpers, release waiting leads through the hosted paths), a new `07-remove.sql` for the helpers and empty ledgers, `06`, and `verify-live.sql`.
3. CHATS alert: do not gate the Central feed on the open panel, and compare per inquiry instead of only the total.
4. Update the two test files to the new signatures and add a test for every confirmed finding: site message in English and Bengali, inflected agency names, an agency recorded by the assistant, a mapped ad with edited text, a catalogue selection after first contact, merges into an owned inquiry, recovery with more blocked customers than the batch, an allocator fault at first contact, the rollback variants and `07-remove`, re-activation, inquiries waiting from before activation, no provider id in the monitor, replay by key and a busy lock.
5. Recompute the pins. Rerun routing, recovery and alert tests, the full suite, `tsc --noEmit` and eslint.
6. Repeat the read-only Central preflight. Write `output/central-default-agency-20261121/RESULT.md`. Update the worklist and the shared handoff.
7. Report to the owner and request approval for the exact production scope: Central SQL `01` → `02` → `03`, activation `04`, optional `06` for first contacts already held, a Master SLA rule for MAHMUDA `no_eligible_staff`, the web release of the CHATS alert through a pull request to `main` with manual Vercel promotion, and one consented owner test message.

## Running the database tests

PostgreSQL cannot start inside the assistant's command sandbox, so run these from a normal terminal. The log is written beside the script.

```bash
bash handoff/central-default-agency-20261121/wip/pgtest.sh routing tests/lead-routing/central-default-agency.test.mjs
```

```bash
bash handoff/central-default-agency-20261121/wip/pgtest.sh recovery tests/lead-routing/central-default-recovery.test.mjs
```

## Decisions for the owner at the final report

- The one-time automatic acknowledgement stays for default leads.
- An ad click that is not mapped to a campaign goes to MAHMUDA.
- A new number that writes about another agency without naming it goes to MAHMUDA.
- Historical CRM customers on the legacy lane are untouched.
- Later free text continues the customer's open lead. A separate lead needs a different catalogue selection or a closed lead.
- The supervisor alert needs a Master SLA rule for MAHMUDA.

## Rules that still apply

- Show the exact scope and get the owner's approval before any production SQL, configuration, permission change or deployment.
- No real customer message without approval.
- Nothing is called verified without production evidence.
- `wip/` is temporary. Delete it once the second iteration is in `scripts/lead-routing/central-default-agency/`.
