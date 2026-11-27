# Master dashboard design rules · PROBASH LINK

Scope: `/admin` and everything under `src/components/master-dashboard/`. Written 27 Nov 2026 after the owner's review (`handoff/master-dashboard-review-20261127/README.md`). Every new panel follows these rules; existing panels are brought in line as they are touched. Tokens come from `src/components/enterprise-ui/theme.css` and switch with `[data-enterprise-theme]`; never hard-code a color in a panel.

## 1. Structure

- **Five sidebar items**, defined once in `navGroups` (`src/lib/master-dashboard/control-center.ts`): Overview · Agencies & Inbox · Finance · Leads & CRM · Settings. Other views are children of one of these and appear only while their group is active. A view's name comes from `navLabels` and nowhere else.
- **One page, one question.** Overview answers "what is stuck today"; Agencies answers "which agency needs me"; Finance answers "where is the money". A panel that answers a different question belongs on a different page.
- **One hero per page.** At most four large numbers (`.kpiValue`, 38px). Everything else is 11–13px body or a table.
- **No empty furniture.** A control with nothing behind it in this scope is not rendered (no disabled "Unavailable" buttons). A card with no live control and no content is not rendered. Data that has not arrived shows `—` in place, never a sentence.

## 2. Tokens

| Purpose | Token | Note |
|---|---|---|
| Page canvas | `--canvas` | |
| Panel surface | `--surface` | one level above canvas |
| Inset surface (inside a panel) | `--soft` | the only allowed nesting level |
| Border | `--line` | 1px, never 2px |
| Text | `--ink` / `--muted` | muted for labels, captions, table heads |
| Brand accent | `--purple` (maps to Electric Cyan `#00C8E8` on navy) | primary action, active nav item, links |
| Status | `--red` `--amber` `--green` + `*-soft` | only for real states, never decoration |
| Sidebar | `--nav-*` | |

Color rule: the accent appears on **one** primary action per panel and on the active nav item. Agency colors appear only in the logo mark. A KPI card is neutral; only its icon carries the status color.

## 3. Scales

- **Radius:** 6px (chips, inputs, small buttons) · 8px (cards, panels, table rows) · 12px (page-level containers, dialogs) · 999px (pills). Nothing else.
- **Type:** 10px captions and table heads (uppercase, +0.3px tracking) · 11px secondary · 12px body · 13px emphasized body · 15px panel title · 17px section title · 22px page title · 38px hero number. Bengali and English share a line only at 12px+ with line-height 1.5 or more.
- **Space:** 4 · 8 · 12 · 16 · 24. Panel padding 16px (12px on mobile). Grid gap 12px.
- **Density:** tables and lists default to `data-compact`; card pages do not.

## 4. Components

- **Panel:** `--surface`, 1px `--line`, radius 8px, heading row = title (15px) + optional 11px subtitle + one action on the right.
- **KPI card:** `--soft` background, no colored border, icon in status color, label 10px uppercase, value 38px. Clickable KPIs are buttons with `aria-pressed`.
- **Table:** full width, 10px uppercase muted head, 12px cells, numbers right-aligned and tabular, row hover `--soft`, one link style per cell (pill, 999px, accent text, `--line` border).
- **Pill / badge:** 999px radius, 10px, 600 weight, soft background + ink of its state. One component, no page-specific variants.
- **Status chip (stale / error):** inline, amber, never a full-width banner; red full-width only when the user's own action failed (sign-out).
- **Empty state:** icon + one 12px sentence that says what is happening ("Records have not loaded yet"), plus a single retry. Never the word "unavailable".
- **Agency card:** one border, one background. Inside: logo mark, name, 3 numbers, status dot, two actions. No card inside a card.

## 5. Language

Every string is a pair via `t(bn, en)` or `label([bn, en])`. Bengali first in the source. Numbers format with `bn-BD` / `en-GB`. No English-only developer words in the UI ("snapshot", "payload", "gateway").

## 6. Checklist before a master panel ships

1. Uses tokens only; renders in light and dark.
2. Radius and type sizes are on the scale above.
3. Nothing disabled or "unavailable" is rendered.
4. One accent action per panel.
5. Name comes from `navLabels`; URL still opens the same view.
6. Checked at 1280px and 375px in the local preview.
