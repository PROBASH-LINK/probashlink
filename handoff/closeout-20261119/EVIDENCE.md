# Closeout evidence — 19 Nov 2026 (Claude)

Command output kept from the closeout session. The scratch log files lived in Claude's temporary folder; this file keeps the parts the closeout relies on. No secret values appear here. Variable names only.

## Environment

- `uname -s`: Darwin (25.5.0) · `node --version`: v24.12.0 · `npm --version`: 11.6.2
- Checkout `/Users/miraj/probashlink`, branch `codex/probashlink-complete-local-20261119`, HEAD `b853a21b` (06:02). Remote `https://github.com/PROBASH-LINK/probashlink.git`. Nothing committed or pushed in this session.
- Dev server identity comes from `.next/dev/lock` inside this checkout. The Claude Bash sandbox hides other processes from `lsof`, so `lsof -a -p <pid> -d cwd` could not be shown here.

| Time (Asia/Dhaka) | pid | Source | Observation |
|---|---|---|---|
| 06:21:39 | 7992 | VS Code terminal (ChatGPT, see SHARED-HANDOFF 06:21) | Served `http://localhost:3000/` for the whole browser smoke check (06:31–06:36). |
| 06:38:37 | 11331 | Restarted outside this session; Claude did not start or stop it | Last write to `.next/dev` at 06:38:40. At 06:41–06:42 `localhost:3000` and `127.0.0.1:3000` refused connections. |
| 06:42:44 | 12006 | Owner asked for `npm run dev`; Claude started the tracked `.claude/launch.json` entry `next-dev` (`npm run dev`) from the Claude app | Log: `next dev --webpack --hostname localhost --port 3000`, `Environments: .env.development.local`, `✓ Ready`, `GET / 200`. |

## Git state

Start (`GIT_OPTIONAL_LOCKS=0 git status --short`):

```
 M next-env.d.ts
```

Start `git diff --stat`: `next-env.d.ts | 4 ++--` (1 file, 2+/2-).

End:

```
 M next-env.d.ts
 M scripts/company-business-schema/impact.mjs
 M tests/security/company-merchant-policy.test.mjs
 M tests/security/passport-reader-destination.test.mjs
```

End `git diff --stat`: 4 files, 14 insertions, 14 deletions (`impact.mjs` 4, merchant test 14, passport test 6, `next-env.d.ts` 4). No `.git/*.lock` left. `npm run typecheck` refreshed the git-ignored `tsconfig.tsbuildinfo`.

## Baseline

- `RESULT.md` was written at 05:48:14. The public-connections code was committed in `013e1148` (05:52:42) together with the company-business work (660 files). Its parent `74a4e5c1` is the baseline for "before this change". The routing test fixes arrived in `b853a21b` (06:02).
- `package-lock.json` is identical in `74a4e5c1`, `013e1148` and HEAD.
- Baseline trees were created read-only with `GIT_OPTIONAL_LOCKS=0 git archive <rev> | tar -x -C $TMPDIR/pl-baseline-<rev>`. Each used a symlink to the main `node_modules`, the same Node and the same commands.

## Lint

`npx eslint scripts/company-business-schema/impact.mjs tests/security/company-merchant-policy.test.mjs tests/security/passport-reader-destination.test.mjs`

Before the rename, exit 1:

```
scripts/company-business-schema/impact.mjs
    4:19  warning  'relative' is defined but never used   @typescript-eslint/no-unused-vars
  768:3   error    Do not assign to the variable `module`. See: https://nextjs.org/docs/messages/no-assign-module-variable  @next/next/no-assign-module-variable
tests/security/company-merchant-policy.test.mjs
  47:7  error  Do not assign to the variable `module`. ...  @next/next/no-assign-module-variable
tests/security/passport-reader-destination.test.mjs
  16:1  error  Do not assign to the variable `module`. ...  @next/next/no-assign-module-variable
✖ 4 problems (3 errors, 1 warning)
```

After the rename, exit 0:

```
scripts/company-business-schema/impact.mjs
  4:19  warning  'relative' is defined but never used  @typescript-eslint/no-unused-vars
✖ 1 problem (0 errors, 1 warning)
```

Whole-repository ESLint:

| Tree | Command | Exit | Result |
|---|---|---|---|
| `74a4e5c1` archive | `npx eslint` | 0 | 0 errors, 170 warnings |
| HEAD archive, before the rename | `npx eslint` | 1 | 3 errors (the three above), 169 warnings |
| HEAD plus the rename, tracked files only | `npx eslint` | 0 | 0 errors, 169 warnings |
| Main tree after the rename | `npm run lint` | 0 | 0 errors, 173 warnings. The 4 extra warnings come from git-ignored files that exist only in the working tree: `android/app/src/main/assets/public/sw.js` (3) and `swe-worker-*.js` (1). |
| Report-time `global-lint.log` | `npm run lint` | — | 3 errors, 175 warnings (before `b853a21b`) |

## Company workspace routing suite

Command: `node --test tests/security/company-workspace-routing.test.mjs`

| Tree | Exit | Result |
|---|---|---|
| `74a4e5c1` | 1 | `Could not find 'tests/security/company-workspace-routing.test.mjs'` (the file was added in `013e1148`) |
| `013e1148` | 1 | 7 pass, 3 fail |
| `013e1148` source with the HEAD test file | 1 | 10 pass, 1 fail. The three reported tests pass. Only the new 11th test fails, with `Missing expected rejection.` It checks the Master identity guard that `b853a21b` added to `src/app/admin/companies/[company]/[module]/page.tsx`. |
| HEAD `b853a21b` | 0 | 11 pass, 0 fail |

First failure at `013e1148`, quoted exactly:

1. `test at tests/security/company-workspace-routing.test.mjs:20:1` — "company module links and search targets preserve company, filters and AL Visa semantics": `AssertionError [ERR_ASSERTION]: Expected values to be strictly equal: 'fit-card' !== null` (line 26).
2. `test at …:33:1` — "each new embedded module and existing Visa bookmark checks the Master and company before rendering": `Expected values to be strictly equal: + actual - expected  + undefined  - 'workflow'`.
3. `test at …:54:1` — "company tools describe the available passport, workflow and receipt controls for the actor": `Expected values to be strictly equal: + actual - expected  + 'Police clearance updates'  - 'Read only'`.

Time dependence: neither the test nor `src/lib/master-dashboard/menu-routes.ts`, `src/lib/companies/catalog.ts` or the module page uses `Date`, `Intl` or `toLocale*`. The suite ran under `TZ` = UTC, Asia/Dhaka, Pacific/Kiritimati and America/Los_Angeles. Each zone also ran with a frozen clock at 2026-01-01T00:00:00Z and at 2027-12-31T23:59:59Z (`node --import fixed-clock.mjs`, which replaces `Date`). `013e1148` gave 7 pass / 3 fail in all 8 runs. HEAD gave 11 pass / 0 fail in all 8 runs.

## Other suites

| Command | Exit | Result |
|---|---|---|
| `node --test tests/security/company-merchant-policy.test.mjs tests/security/passport-reader-destination.test.mjs` (after the rename) | 0 | 9/9 |
| `npm run test:security` | 0 | 324/324, 0 skipped. Includes `company-development-impact.test.mjs` for `impact.mjs`. |
| `node --test tests/marketplace/*.test.mjs` | 0 | 5/5 |
| `npm run typecheck` | 0 | `tsc --noEmit` clean |

## Production build

The main tree was never built, and its `.next/BUILD_ID` stayed at 05:44:39. Builds ran in `$TMPDIR/pl-build-head`, a HEAD archive plus the working diff with a `node_modules` symlink. `npm run build:safe` was not run because `package.json` points it at `scripts/isolation.mjs`. That file exists neither in this checkout nor in `/Users/miraj/.codex/worktrees/6b56/probashlink`.

| Run | Environment | Exit | Result |
|---|---|---|---|
| 1 | No production env file. The checkout has only `.env.development.local` and `.env.example`, and a production build ignores the development file. | 1 | `Error occurred prerendering page "/services/malaysia/thank-you"` → `Error: AUTH_NOT_CONFIGURED` |
| 2 | Same variable names as `.env.development.local`, copied as a temporary `.env.local` | 1 | Same error. That file has no `NEXT_PUBLIC_SUPABASE_*` names. The temporary copy was deleted afterwards. |
| 3 | Loopback URL plus the literal key `fixture` | 1 | Same error. `publicAuthConfiguration` rejects the key format. |
| 4 | The synthetic public configuration used by `output/company-business-completion-20261119/feature-parity/build-offline.py` in the shared workspace: `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54329`, a random `sb_publishable_…` key, `APP_ENV=isolated`, `APP_ORIGIN=http://127.0.0.1:39841`, `COMPANY_WORKSPACE_WRITES_ENABLED=false` | 0 | `✓ Generating static pages (128/128)`, BUILD_ID `BPXK7NfYcgfcOQ0eEHvhH` |

The report-time build loaded `.env.local` (`- Environments: .env.local`). That file is no longer in this checkout.

## Browser smoke check

Built-in browser, dev server pid 7992, 06:31–06:36. Local and demo data only.

1. `/` loaded in Light. The public theme cookie `probashlink-market-theme` was absent.
2. Clicked সৌদি আরব → `/countries/saudi-arabia?country=saudi-arabia`.
3. Clicked ড্রাইভিং ও পরিবহন → `/jobs?country=saudi-arabia&work=driving`. The agency filter defaults to "সব এজেন্সি" (empty value).
4. Clicked "WhatsApp-এ সহায়তা নিন" → `/contact?country=saudi-arabia&work=driving`. The page shows `https://wa.me/8801321586501` with `target=_blank` and `rel="noopener noreferrer"`. The prefill reads: `PROBASH LINK, বিদেশে কাজের বিষয়ে তথ্য জানতে চাই। / দেশ: সৌদি আরব / কাজের ধরন: ড্রাইভিং ও পরিবহন / পছন্দের এজেন্সি: পছন্দ নির্দিষ্ট করিনি / অনুগ্রহ করে পরবর্তী ধাপ জানাবেন।` The account is shown as AL ISLAH INTERNATIONAL RL-1628, +880 1321-586501. The link was only read. It was not opened and no message was sent.
5. On `/agencies/alislah`, clicked "WhatsApp-এ আলোচনা করুন" → `/contact?agency=alislah`. The prefill contains `পছন্দের এজেন্সি: AL ISLAH INTERNATIONAL`, and country and job read "নির্বাচন করা হয়নি". The prefill has no separate Ref code.
6. Theme results:
   - Dark: cookie `dark`, body `rgb(13, 21, 33)`.
   - System with OS light emulated: `rgb(255, 255, 255)`.
   - System with OS dark emulated: `rgb(13, 21, 33)`.
   - Then Light again. Finally the cookie was deleted, which restores the original "(none)" state.
7. `/agency-join`, steps 1 to 3, with fictional data: "Closeout Demo Agency (কাল্পনিক)", recruiting, "Demo Contact", +8801000000001 (010 is not an operator prefix), closeout-demo@example.com, Saudi Arabia, Driving. `POST /api/marketplace/agency-applications` returned `201 Created`. The receipt read "স্থানীয় আবেদন সংরক্ষিত · পর্যালোচনার অপেক্ষায়", reference `PL-AG-50C4BF61204040AB`, 19 Nov 2026 06:35.
8. Local store, read-only: `~/Library/Application Support/ProbashLink/public-marketplace-demo/partner-applications.sqlite` has table `agency_applications` with 2 `review-pending` rows: the earlier fictional demo and `PL-AG-50C4BF61204040AB`.
9. Claim scan of the text of 8 visited routes: no delivery, sent or assignment claim. The only match, "ডেলিভার", is the sample service name "ডেলিভারি সহায়তা / Delivery support". The fictional applicant appears on no public page.

## Later evidence (same day, after the closeout)

### Independent review (workflow run `wf_3f62ceb0-90b`)

Three reviewers read the diff, one each for the theme toggle, the language toggle and accessibility, and the lint renames. For each finding, a separate skeptic tried to refute it.

| Area | Finding | Verdict |
|---|---|---|
| Lint renames | None. Undoing the renames reproduces HEAD byte for byte, scope analysis shows the same bindings, `pathImpact` returns identical JSON for all 1,673 paths, and 13/13 tests pass. | — |
| Language link | The visible "BN" does not match the accessible name "Switch to English" (WCAG 2.5.3). | Refuted: the mismatch existed before this diff and fails the same way before and after. |
| Theme toggle | With a stored `system` cookie and a dark OS, the button showed a moon until hydration. | Confirmed; fixed in `ce54b091`. |

### Theme icon fix (`ce54b091`)

Before hydration: the page was loaded in an iframe with `sandbox="allow-same-origin"`. Scripts were off, so the buttons stayed disabled and nothing hydrated.

| OS scheme | Cookie | Visible icon | Label |
|---|---|---|---|
| light | light | moon | গাঢ় থিম চালু করুন |
| light | dark | sun | হালকা থিম চালু করুন |
| light | system | moon | থিম বদলান |
| dark | light | moon | গাঢ় থিম চালু করুন |
| dark | dark | sun | হালকা থিম চালু করুন |
| dark | system | sun (it was a moon before the fix) | থিম বদলান |

After hydration, with a dark OS and the cookie `system`: a sun with "হালকা থিম চালু করুন". One click gives light (moon), the next gives dark (sun). No hydration warning appeared in the console.

Checks:
- ESLint, typecheck, and the full lint (0 errors) passed.
- Marketplace and public tests 10/10; `test:security` 324/324.
- The isolated build exited 0.

### Secret scan before the first push

`npm run scan:secrets` runs `scripts/scan-release-secrets.mjs`. It exited 1 with 4 findings. `--details` prints file and line only, never values.
- `supabase_secret_key` in `tests/security/company-principal-edge.test.mjs` at lines 11, 41 and 75. The value is `sb_secret_fixture` followed by sequential digits.
- `credential_literal` in `tests/security/company-connection-preview.test.mjs` at line 34. The value starts with `sb_publishable_fixture`.

All four are synthetic fixtures added in `013e1148`. The repository is private: an anonymous `git ls-remote` fails.

### Pushes to `codex/probashlink-complete-local-20261119`

1. Created the branch at `eae741c8`. This also published `013e1148` and `b853a21b`, which had been local only. The upstream-tracking setting was not saved because the sandbox blocks writing `.git/config`. VS Code set the upstream later, at 07:42, when it linked the branch to PR #3.
2. `eae741c8..ce54b091`.
3. `ce54b091..11d856d0`. Remote and local match.

### Vercel preview failure and fix (`11d856d0`)

**Cause:** line 8 of `.vercelignore` (`/supabase`). Two files in the Next.js build graph import from that folder (`src/lib/lead-routing/intake.mjs` imports it too, but only `scripts/lead-routing/*` uses that file, so it did not affect the build):
- `src/lib/companies/primary-business.ts` imports `../../../supabase/functions/_shared/principal-signature` at runtime;
- `src/lib/lead-routing/marketplace-context-review.ts` type-imports `../../../supabase/functions/ai-channel/protocol`.

**Reproduction:** a `git archive HEAD` copy with the `.vercelignore` paths removed, built with synthetic public Supabase config and `next build --webpack`. The removed paths: `.vercel`, `.next`, `output`, `services`, `supabase`, `tests`, `edge-functions`, `database-candidates`, `chrome-extension`, `.env*`, `*.tsbuildinfo`, `*.private` and key files.

| Step | Result |
|---|---|
| HEAD `ce54b091` | Exit 1: `Module not found: Can't resolve '../../../supabase/functions/_shared/principal-signature'`, import trace `./src/app/api/companies/ayman/work-categories/route.ts`. This is the same error as the Vercel log. |
| Signer copy added | Compile passes. TypeScript then fails: `src/lib/lead-routing/marketplace-context-review.ts(2,40): error TS2307: Cannot find module '../../../supabase/functions/ai-channel/protocol'`. |
| Both copies added | Exit 0: compile, TypeScript and 128/128 pages pass, BUILD_ID `_qUvet-OXjFudcxUWEw47`. |

**Drift guards:**
- `company-principal-app.test.mjs`: "the application signer stays a byte-identical copy of the Edge function signer".
- `public-marketplace-contact.test.mjs`: "the app-side channel types stay identical to the Edge protocol definitions".

**Checks after the fix:** ESLint exit 0, typecheck passes, full lint 0 errors and 173 warnings, `test:security` 326/326, marketplace tests 5/5.

**Vercel deployments of this branch** (team and project `probashlink`; the first four are previews with no target):

| Deployment | Commit | State |
|---|---|---|
| `dpl_6zpcMQtvaBfftb3mchzsa5VvVFAz` | `eae741c8` | ERROR |
| `dpl_FodF8JW5hEnEUuA2FxHmbtwb7Bny` | `ce54b091` | ERROR |
| `dpl_6nQNFn48qYo4Qyt2vuV1JXe1btUT` | `eae741c8` | ERROR |
| `dpl_G7zwyPh4ovMP8L9X4fJkYdGwDDdu` | `11d856d0` | READY. Log: "Compiled successfully in 65s", "Finished TypeScript in 57s", "Generating static pages … (128/128)", "Build Completed in /vercel/output [3m]", "Deployment completed". |
| `dpl_Hy8jSrVLkg5wqr8QcqQzPR8pfAzd` | `11d856d0` | READY, target production, source "redeploy", created 07:35:19. Not done by Claude. |
| `dpl_EwTLvkC94djFEaa8nUrL1pgEZK7j` | `11d856d0` | READY, target production, source "redeploy", created 07:35:32. Not done by Claude. The `probashlink.com` alias still points at `dpl_HXV8YCiaP4xaK8DAru58t2iGCZmJ` (`main`). |

### Pull request

PR #3, https://github.com/PROBASH-LINK/probashlink/pull/3, was opened by the owner on GitHub. Checked in the owner's Chrome:
- Open, base `main`, head `codex/probashlink-complete-local-20261119`;
- 7 commits, 666 files changed;
- "All checks have passed" and "No description provided".

This session could not bind the PR, because `gh` is not signed in on this machine.

### Dev server

It is still running at http://localhost:3000/ from this checkout: pid 12006, started 06:42:44 through `.claude/launch.json` → `next-dev` (`npm run dev`).

### Root redirect report (08:0x)

Owner: https://probashlink.com/ redirects to `/admin`.

Live checks with curl (normal browser user agent):

| URL | Result |
|---|---|
| https://probashlink.com/ | 307 → `/admin` (the followed page is "Sign in · PROBASHLINK") |
| https://www.probashlink.com/ | 308 → https://probashlink.com/ |
| https://probashlink.com/countries | 404 |
| https://probashlink.com/ with user agent `ProbashLinkShell/2` | 307 → `/admin` |

Vercel (read-only through the Vercel MCP): the alias `probashlink.com` points at `dpl_HXV8YCiaP4xaK8DAru58t2iGCZmJ`, commit `c8b30399` on `main`, alias updated 18 Nov 01:18. `git show origin/main:src/lib/security/workspace-routing.ts` line 15: `if (url.pathname === '/') return {location: \`${workspaceOrigin}/admin${url.search}\`, status: 307};`. `main` has no `src/components/market` files.

Branch rule (`013e1148` changed that line to apply only when the user agent matches `ProbashLinkShell/<n>`), evaluated with the transpiled module:

| Request | Result |
|---|---|
| `/` normal browser, iPhone Safari, Chrome | serve the page |
| `/?lang=en` browser | serve the page |
| `/` with `ProbashLinkShell/1`, `/2` | 307 → `https://probashlink.com/admin` |
| `https://www.probashlink.com/` | 307 → `https://probashlink.com/` |
| `/countries`, `/admin` | serve the page |
| `/account` | customer-unavailable page |

Local dev server (this checkout): `fetch('/')` → 200, title "PROBASH LINK | বিদেশে কাজ ও এজেন্সির তথ্য"; server log `GET / 200`.

Test added: `tests/security/workspace-root-routing.test.mjs` (2 tests).

Company domains, live: flyayman.com 307, srprl33.com 307, thawabetra.com 308, alislahint.com 307, alwafint.com 307, all → https://probashlink.com/. The project's domain records for these hosts carry `redirect: probashlink.com` with `updatedAt` between 07:26:53 and 07:30:38 today. Production-target deployments of `11d856d0`: `dpl_Hy8jSrVLkg5wqr8QcqQzPR8pfAzd` (07:35:19) and `dpl_EwTLvkC94djFEaa8nUrL1pgEZK7j` (07:35:32, READY 07:37:37), source "redeploy"; neither moved the `probashlink.com` alias. Claude did none of these Vercel changes.
