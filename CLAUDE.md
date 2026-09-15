# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

"Al Islah Int" — a manpower/recruitment agency's public marketing site plus an internal
operations system (lead intake, staff/agent CRM, visa & passport processing workflow) for a
Bangladeshi overseas-employment business. Built with Next.js (App Router), Supabase, and
React Query, and also shipped as an Android app via Capacitor (pointed at the live production
domain, not a local build). Most in-app copy, comments, and WhatsApp/SMS message templates are
written in Bengali.

## Commands

```bash
npm run dev      # next dev --webpack
npm run build    # next build --webpack
npm run start    # next start (serve production build)
npm run lint     # eslint
```

There is no test suite/framework configured in this repo.

Note: `next.config.ts` sets `typescript.ignoreBuildErrors: true`, so `npm run build` will
succeed even with TypeScript type errors. Don't rely on the build to catch type issues — check
with your editor's TS server or read the affected files directly.

## Architecture

### Three separate portals, one Next.js app

The App Router hosts the public marketing site plus three independent internal portals, each
with its own `login/` and `dashboard/` routes:

- `src/app/agent/` — external agent portal
- `src/app/ksa/` — Saudi Arabia (KSA)-side staff portal
- `src/app/management/` — main internal management/staff dashboard (by far the largest, with
  dozens of sub-pages under `management/dashboard/*` for leads, passports, visas, payments,
  commissions, staff, reports, etc.)

**Auth is entirely client-side and per-portal**, not shared: each login page requests an OTP
over WhatsApp, checks the phone against the `staff_list` Supabase table, and on success stores a
plain JSON user object in `localStorage.currentUser`. There is no Next.js middleware and no
server-verified session — each dashboard `layout.tsx` reads `localStorage` on mount and
redirects to its own login page if missing. Treat any "auth" logic here as UI-level gating, not
a real security boundary.

A related "magic link" mechanism lets a staff member land straight in a dashboard already
logged in: URLs carry `?u=<username>&key=alislah_auth_1628`, and the dashboard layout accepts
this static, hardcoded key to populate `localStorage.currentUser` from `staff_list`. These links
are generated server-side in `src/app/actions.ts` and sent via WhatsApp when a lead is assigned.

### Supabase access — two client constructors in use

- `src/lib/supabase.ts` — plain `createClient` from `@supabase/supabase-js`, used in most
  client components, server actions, and API routes.
- `src/utils/supabase/client.ts` — `createBrowserClient` from `@supabase/ssr`, used specifically
  by the React Query hooks in `hooks/useSupabaseData.ts`.

Match whichever pattern the surrounding file already uses rather than introducing a third.

### Data fetching

`src/app/providers.tsx` wraps the app in a `QueryClientProvider` (1 minute default staleTime).
`hooks/useSupabaseData.ts` defines the shared React Query hooks (`useCountries`,
`useWorkCategories`, `useStaffList`, `useInterviewList`, `useLeads`, `usePassportList`), each
with a `staleTime` tuned to how often that table changes (e.g. leads: 30s, countries: 24h).
Prefer adding new cross-page data needs here rather than ad hoc `supabase.from(...)` calls
scattered through components, though plenty of existing pages do query Supabase directly inline.

### Lead distribution (core business logic)

New leads (from the public `/apply` page, remote-apply, or recycled leads) are assigned to
staff via a round-robin-with-anti-hoarding algorithm implemented in two places that must be
kept in sync:

- `src/lib/leadDistribution.ts` (`distributeLead`) — used by `src/app/api/lead/*` routes.
- `src/app/actions.ts` (`createLeadWithStaffAssignment`) — a server action described in comments
  as mirroring the same `/apply` logic.

The algorithm: pull today's leads (Asia/Dhaka day boundary) and active staff (`on_ad === true`
in `staff_list`), exclude staff who are inactive >60 min, over the daily cap (150 leads), or
"blocked" (too many uncalled `status: 'New'` leads recently), then round-robin among the
remaining staff ranked by fewest uncalled leads. On assignment, a WhatsApp message with a magic
login link is sent to the assigned staff member via UltraMsg. If you change this logic in one
place, check whether the other needs the same change.

### Cron jobs

`vercel.json` defines Vercel Cron schedules hitting routes under `src/app/api/cron/*`:
SLA reassignment (leads uncalled too long get reassigned, every minute), daily/weekly reports,
follow-up reminders, and WhatsApp warning notices. These are plain `GET` route handlers with
`export const dynamic = 'force-dynamic'`.

### Third-party integrations — credentials are hardcoded, not centralized

WhatsApp (UltraMsg instance ID + token), the BulkSMSBD SMS API key, and the magic-link auth key
(`alislah_auth_1628`) are hardcoded as literals directly inside multiple files (`actions.ts`,
several `api/cron/*` and `api/lead/*` routes) rather than read from environment variables or a
shared config module, even though equivalent values also exist in `.env.local`
(`ULTRAMSG_INSTANCE_ID`, `ULTRAMSG_TOKEN`, `SMS_API_KEY`, `SMS_SENDER_ID`). When rotating a
credential or fixing integration behavior, grep for the literal value — updating the env var
alone will not update the hardcoded copies.

### PWA + Android

`next.config.ts` wraps the app with `@ducanh2912/next-pwa` (disabled in development).
`capacitor.config.ts` configures the Android app to load `https://alislahint.com` directly
(not the local `webDir`), so the Android shell always reflects whatever is live in production.
