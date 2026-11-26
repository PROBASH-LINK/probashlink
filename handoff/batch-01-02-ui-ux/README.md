# Batch 01 & 02 — Enterprise UI/UX line · handoff for the next agent

Last updated: 26 November 2026, 21:15 (Dhaka). Written for any chat or AI agent that opens this
repository in VS Code and has to continue, review or extend this work. Everything below was
measured in this workspace; the full evidence log is `docs/batch-01-02/world-class-ui-ux.md` (§1–25).

## বাংলা সারসংক্ষেপ

- **কী হয়েছে:** লগইন + পাঁচ ড্যাশবোর্ড (`/admin`, `/central`, `/agency-admin`, `/staff-dashboard`, `/marketing-dashboard`) + Audit Center + Workflow Center একটি ব্র্যান্ড ডিজাইন সিস্টেমে (নেভি `#0B1533`, সায়ান `#00C8E8`, সাদা, সিলভার `#A6BED1`); বাংলা/English, Light/Dark/System; প্রতিটি ড্যাশবোর্ডে গ্রুপড KPI ওভারভিউ ও ঘন রেকর্ড-সারি। লজিক, API, অনুমতি, RLS, Maker–Checker–Poster অপরিবর্তিত।
- **কোথায় আছে:** VS Code প্রজেক্ট (`/Users/miraj/probashlink`) এখন ব্রাঞ্চ `integration/batch-01-02-ui-ux-20261126` — এতে পাবলিক-সাইট রিলিজ + Batch 02 + Medical WIP + এই UI/UX লাইন সব আছে। বিশুদ্ধ UI/UX লাইন: `codex/batch-01-02-world-class-ui-ux` (worktree `.worktrees/batch-01-02-ui-ux`, পোর্ট 3100)।
- **কীভাবে দেখবেন:** http://localhost:3000 (আপনার লগইন) · http://localhost:3100 (read-only relay) · fixture live review http://localhost:44779/ (সব রোল, লগইন ছাড়া) · Master নমুনা প্রিভিউ http://localhost:3102/upgrade-preview/master?view=overview&scope=all · গ্যালারি http://localhost:3101/ — চালু না থাকলে §3-এর কমান্ড।
- **কী বাকি:** মালিকের রিভিউ/মার্কআপ; `/admin/*` সাব-অ্যাপ ও legacy `/management/dashboard/*` (শুধু palette পেয়েছে); Google লগইনের Redirect URL (3100); axe/Lighthouse। মালিক ছাড়া কেউ main-এ merge করবে না।
- **রিপোর্টের ধরন:** বাংলায়, **Completed | Tested | Pending | Preview URL** — প্রমাণ ছাড়া কোনো দাবি নয়।

## 1. Where things are

| Item | Value |
|---|---|
| Primary checkout (VS Code, port 3000) | `/Users/miraj/probashlink` on **`integration/batch-01-02-ui-ux-20261126`** @ `39985695` = `claude/public-site-release-20261126` (`60644288`) ∪ UI/UX line (`6ce27853`) + merge (`697e8724`) + docs §25 |
| Pure UI/UX line | branch **`codex/batch-01-02-world-class-ui-ux`** @ `6ce27853`, base `5f1bb1c7` (= `codex/batch-03-medical-primary` tip); worktree `.worktrees/batch-01-02-ui-ux` |
| UI/UX commits (9) | `f641414a` design system + shells + login · `dec3b6d5` report · `1912a0b4` dev CSP · `fddb79f4` Master pass · `2c89fd55` Central + live review · `94dd36d4` Agency · `f4de2be8` Staff · `f19ccabd` Marketing · `6ce27853` Audit + Workflow |
| Untouched | `claude/public-site-release-20261126`, `codex/batch-03-medical-primary`, `main` (`89d9dfee`), GitHub (nothing pushed, no merge), PR #20 |
| Other worktrees of this line | `.worktrees/batch-01-02-baseline` (`5f1bb1c7` detached — "before" screenshots) · `.worktrees/batch-01-02-preview` (detached `1912a0b4` + rsynced `src/`; sample-data Master preview, port 3102) · `.worktrees/batch-01-02-release-integration` (detached scratch at `697e8724`; safe to `git worktree remove` once the owner agrees) |
| Merge resolution | only `src/components/market/AgencyJoin.tsx`: release markup kept, Sprint 10 application tracker + licence note + duplicate message re-added (`tests/marketplace/agency-intake.test.mjs` passes) |
| Local-only artefacts | `.worktrees/batch-01-02-ui-ux/output/batch-01-02-ui-ux/{before,after,responsive,master-preview}` screenshots + `index.html` galleries (untracked, ~50 MB); `.worktrees/preview-3102.sh` (launcher for port 3102, outside git) |
| Evidence report | `docs/batch-01-02/world-class-ui-ux.md` §1–25 (also in the Claude Project as `claude/batch-01-02/world-class-ui-ux.md`) |

Switching the primary back: `git checkout claude/public-site-release-20261126` (the untracked `handoff/primary-development/README.md` notes from the release session were kept; they now show as a modification of the tracked file).

## 2. Map of the code

- **Design system** — `src/components/enterprise-ui/`: `theme.css` (tokens `--ent-*`, scoped under `[data-enterprise-ui]` / `[data-enterprise-palette]`, `light-dark()` + `color-scheme`), `EnterpriseShell.tsx` + `shell.module.css` (rail, topbar, context bar, drawer, mobile section strip), `EnterprisePage.tsx`, `EnterprisePreferences.tsx` (`EnterpriseDisplayProvider`, `EnterpriseDisplayControls show="language|theme|all"`), `EnterpriseDisplay.tsx`, `EnterpriseBrand.tsx`; `src/lib/enterprise-ui/` (`preferences.ts`, `language-store.ts`, `display-store.ts`, `server.ts`, `status.ts` → `statusTone()`). Language key `probashlink-master-language` (shared with Master and Medical), theme key/cookie `probashlink-enterprise-theme`, language cookie `probashlink-enterprise-language`; page defaults are never persisted as a preference. `data-natural-case` turns off all-caps (`globals.css`).
- **Shared dashboard presentation** — `src/components/central-dashboard/CentralSections.tsx` exports `MetricGrid` (metric tiles: icon chip, domain tone, `grouped` overview layout with domain groups + one "Not in your permissions" strip; callers pass `present(m) → {label, value, unit?, stateLabel, source?}`), `formatMetricValue`, `reportSource`, `RequestState`. Group/icon/tone maps live at the top of that file (keys for Central, Agency, Staff, Marketing incl. `leadStatus_*` prefix, Audit `audit*`, Workflow `wf*`). `central-dashboard.module.css` is shared by Central, Agency, Staff, Marketing and Medical screens: new layouts live only behind the modifiers `.metricsRich`, `.recordsDense`, `.toolbar`, `.metricGroups`, `.metricsDenied`, `--metric-min`; the generic rules (`.records li`, `.rowHeading span` pill, standalone `.filters` card) must stay as they are.
- **Per dashboard** — Master: `master-dashboard/*.module.css` v2 `@media screen` layers (`master-control-center.module.css` is **CRLF**), `master-executive-overview`, `agency-dashboard`, `agency-management`, `master-sections`; staff directory `master-staff/CentralStaffDirectory.tsx` + `.staff.directory` layer; sample-data preview `src/app/upgrade-preview/master/page.tsx` (wrapped in `EnterpriseDisplay` + `data-natural-case`). Central: `CentralSections.tsx`/`CentralDashboard.tsx`. Agency: `agency-dashboard/AgencyWorkspace.tsx`. Staff: `staff-dashboard/StaffWorkspace.tsx`. Marketing: `marketing-dashboard/MarketingWorkspace.tsx`. Audit: `audit-center/AuditResults.tsx` + `audit-center.module.css` (badge rule `.main span[data-state]`, timeline grid). Workflow: `workflow-center/WorkflowQueue.tsx` + `workflow.module.css`. Login: `components/auth/VerifiedLogin.tsx` + `login.module.css` (single page; `signInWithOAuth`, resume, callback error, retry untouched). Access-control and invitations pages use `EnterprisePage`.
- **Dev launcher** — `scripts/development/{config,start,relay}.mjs`: ports from `PROBASHLINK_LOCAL_APP_PORT` / `PROBASHLINK_LOCAL_RELAY_PORT` (defaults 3000 / 54328), read-only relay, sandbox-exec; `next.config.ts` dev CSP and `isLocalReadRelay` (`src/lib/lead-routing/communication-mode.ts`) accept the declared loopback pair only.
- **Test tooling** — `tests/fixtures/enterprise-shell.mjs` (render stub for the vm harnesses), `tests/fixtures/dashboard-entry.mjs` (EnterpriseDisplay unwrap), `tests/visual/batch-01-02-ui-ux/`: `capture.mjs` (fixture screenshots, overflow + landmark checks), `gallery.mjs`, `serve.mjs`, `preferences-check.mjs`, `master-preview.mjs`, `live.mjs`.

## 3. Running things (all loopback)

| Port | What | Start |
|---|---|---|
| 3000 | primary checkout (VS Code) | currently plain `npm run dev` started by the public-site release session (no read-only relay → dashboards use `.env.local` Supabase directly). Read-only mode as before: stop it, then `node scripts/development/start.mjs` (3000 + relay 54328) |
| 3100 | UI/UX worktree, read-only relay 54329 | `cd .worktrees/batch-01-02-ui-ux && PROBASHLINK_LOCAL_APP_PORT=3100 PROBASHLINK_LOCAL_RELAY_PORT=54329 nohup node scripts/development/start.mjs > /tmp/pl-uiux-dev.log 2>&1 &` — email/password sign-in works; Google needs `http://localhost:3100/auth/callback` added to Supabase Auth → URL Configuration → Redirect URLs (owner-side, hosted config) |
| 3102 | sample-data Master preview (no sign-in) | `/Users/miraj/probashlink/.worktrees/preview-3102.sh` (runs `next dev --port 3102` in `.worktrees/batch-01-02-preview` with `UPGRADE_PREVIEW=true APP_ENV=isolated PROBASHLINK_LOCAL_READ_ONLY=true`); refresh sources with `rsync -a --delete .worktrees/batch-01-02-ui-ux/src/ .worktrees/batch-01-02-preview/src/`; open `/upgrade-preview/master?view=overview&scope=all` (`view=companies|operations|inbox|finance|staff|reports`) |
| 3101 | before/after gallery | `cd .worktrees/batch-01-02-ui-ux && node tests/visual/batch-01-02-ui-ux/serve.mjs --port=3101` |
| 44771 / 44772 | fixture harness (PGlite + `next start`) used by browser suites, `capture.mjs`, `live.mjs` | needs a fixture build first (see §4); one harness at a time on these ports |
| 44779 | live design review, every role, fixture data | `node tests/visual/batch-01-02-ui-ux/live.mjs` (menu → role → dashboard on 44772; sessions last 60 min). Stop it (`pkill -f live.mjs`) before running browser suites or captures. In the Claude desktop browser pane cross-port links do not follow: load `http://localhost:44779/login?as=central` (sets the cookie), then navigate the pane to `http://localhost:44772/central?agency=alislah` |

Node 24 (`node_modules` in the worktrees is a symlink to the primary's). Playwright: `/Users/miraj/Library/Caches/pl-uiux-tools/node_modules/playwright`; Chrome: `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` (env `PL_PLAYWRIGHT` / `PL_CHROME`, or `SPRINTNN_PLAYWRIGHT` / `SPRINTNN_CHROME` for the suites). Killing all node processes kills every server above.

## 4. Verification playbook ("done" means all of this)

1. `npx tsc --noEmit -p tsconfig.json` → 0 errors. `npx eslint <changed files>` → 0 (repo-wide `npm run lint` has pre-existing `react-hooks/set-state-in-effect` errors in `master-dashboard/AgencyCommunicationKpis.tsx` and `AgencyIntake.tsx` — not from this line).
2. Unit/security: `node --test tests/security/sprint1[1-8]-*.test.mjs tests/security/login-initialization.test.mjs tests/security/local-public-catalog.test.mjs tests/marketplace/agency-intake.test.mjs` (14 pre-existing `# SKIP`s need an external writer source). The S13–S16 UI harnesses render the real components inside `vm` with explicit module maps: any new import in `CentralSections.tsx` or the dashboards must exist there (`lucide-react` is a Proxy mock, CSS modules are `{}`).
3. Fixture build (harness only — inlines loopback origins, never deploy it): `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:44771 NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa APP_ORIGIN=http://localhost:44772 npm run build`.
4. Browser suites — run **directly with node**, never `node --test` (that reports a false "1 pass" in ~3 s): `DASHBOARD_TEST_APP_PORT=44772 DASHBOARD_TEST_API_PORT=44771 SPRINT13_PLAYWRIGHT=<playwright> SPRINT13_CHROME=<chrome> node tests/browser/sprint13-central.browser.mjs` → exit 0 with 11 `pass` lines; S14 10; S15 10 (+2 writer-source steps skipped); S16 11; S17 9 lines; S18 7 lines (1 skipped). Last green run: 26 Nov 20:25–20:47 on `6ce27853` and on the integration tree (S13, S17).
5. Screenshots: `node tests/visual/batch-01-02-ui-ux/capture.mjs --out=output/batch-01-02-ui-ux/after --label=after [--only=page,…] [--modes=all|light|en-light,bn-dark] [--devices=desktop|mobile|all] [--widths=320,375,390,768,1024,1440,1672,1920]` → must report `0 problems` (no horizontal overflow, exactly one `<main>`, ≥1 `h1`); then `node tests/visual/batch-01-02-ui-ux/gallery.mjs`. Master control-center views: `node tests/visual/batch-01-02-ui-ux/master-preview.mjs --origin=http://localhost:3102`. Preference independence: `node tests/visual/batch-01-02-ui-ux/preferences-check.mjs` (5 checks).
6. Selectors the suites depend on — keep them: headings by exact name (`Central Admin`, `Overview`, `Finance`, `Tasks`, `Compare agencies`, `Agency Admin`, `Recorded activity`, `অডিট কেন্দ্র`); `getByLabel('Assigned agency')` = `#central-agency`; rows are `<li>` (`getByRole('listitem')`) whose label ends with `#<id>`; exactly one `combobox` per task row; buttons `Review change`, `Confirm status change`, `Confirm change`, `Staff access`, `Review invitation`, `Event details`, `Apply filters`, `Table`, `Timeline`, `Export CSV`; searchbox `Search records`; texts `No matching records.`, `Access denied`, `Verified empty`, `Source unavailable`, `Read-only workspace view`, `Agency report`, `<strong>{n}</strong>` metric values, `dateTime="…"` on report times; language segment button `বাংলা`; invitations `গ্রহণ করুন` / `নিশ্চিত করুন`.

## 5. Rules that stay in force (owner's brief)

No production deployment · no hosted database migration · no GitHub `main` merge · no change to PR #20 · no destructive git (no reset/force/rebase of shared branches) · no real WhatsApp messages, advertising spend or financial transactions · no permission changes · no fabricated business data · no personal/confidential data in screenshots (fixtures only) · do not touch Batch 03 Medical (`src/components/medical-ui`, `/medical*`, Gate B SQL, hosted Medical activation HOLD) · keep auth, RLS, agency isolation, the seven roles, Central ≤ 3 agencies, Maker–Checker–Poster, financial calculations and Official WhatsApp (no UltraMsg fallback) exactly as they are · other developers' branches/worktrees are theirs · never claim a result that was not measured. Agents do not type the owner's credentials and do not change hosted Supabase auth config.

Owner working style: work first, minimal tokens, targeted inspection, essential tests only, reuse existing code; final reports in Bengali as **Completed | Tested | Pending | Preview URL**. Design decisions already taken by the owner: brand palette above (medical-slip blues allowed as secondary), login is a single page with the language/theme controls centred just above the card and minimal copy, no all-caps, "10/10" is a self-assessed checklist until the owner has reviewed each screen.

## 6. Pending / suggested next steps

1. Owner review of each dashboard (live review 44779, 3100, 3000) — apply the marked changes, re-run §4 for the touched pages.
2. `/admin/*` sub-apps (`/admin/staff`, `/admin/reports/hourly`, `/admin/agency-applications`, AI, companies modules) and legacy `/management/dashboard/*` (60+ routes) only received the palette retune — route-by-route move into `EnterpriseShell` is the next batch (inventory in report §1 and §19.1).
3. Google sign-in on 3100: owner adds the redirect URL (hosted config).
4. axe-core pass inside `capture.mjs`, Lighthouse on the primary routes, density (compact/comfortable) option.
5. Fixture Master `?view=…` pages bounce to `/admin` (snapshot read 401 → `/login` → `/admin`); the control-center views are evidenced through the 3102 preview matrix only.
6. Merge path is the owner's decision: integration branch → review → main. Scratch worktree `.worktrees/batch-01-02-release-integration` and `.worktrees/batch-01-02-baseline` can be removed when no longer needed.

## 7. Gotchas

- `src/components/master-dashboard/master-control-center.module.css` is CRLF: edit with a tool that preserves `\r\n` (e.g. read → replace → write with `.replace('\n','\r\n')`); a line-ending conversion shows up as a 1300-line diff.
- Next 16 refuses a second dev server in the same directory — that is why the sample-data preview runs from a detached worktree.
- The fixture app answers `/` with 500 (no marketplace project configured); the dashboards work.
- Fixture session cookie is `sb-127-auth-token` on host `localhost` (port-agnostic, harmless for the real apps whose cookie name differs).
- Sandboxed shells that mount this folder cannot run git here (lock files) — run git on the Mac itself.
- When the owner reviews in the Claude desktop browser pane, the pane blocks cross-port navigation initiated by a page; navigate the pane directly.
