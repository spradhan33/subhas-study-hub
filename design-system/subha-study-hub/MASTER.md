# Subha's Study Hub — Unified Three-Skill Master Design System

> Synthesized from **UI/UX Pro Max** (`ui-ux-pro-max`), **Taste Skill** (`redesign-existing-projects`), and **Unslop** (`unslop` by `@heydamir`, CC BY 4.0).

## 1. Visual Direction & Token Ramp

**Concept**: Late-Night Study Logbook — graphite drafting surfaces in dark mode, warm paper notebook in light mode, single warm amber focus accent, semantic emerald for verified independent mastery, and semantic crimson solely for overdue alerts / destructive confirmations. Zero gradients, zero glass blur bloat, zero decorative glow.

| Semantic Token | Dark Mode (Default) | Light Mode | Role |
| --- | --- | --- | --- |
| `--sidebar` | `#0f0f10` | `#efe9df` | Recessed primary navigation rail |
| `--bg` | `#141415` | `#f7f4ee` | Canvas background |
| `--surface` | `#19191b` | `#fdfbf7` | Primary panels & logbook cards |
| `--elevated` | `#232325` | `#efe9df` | Inputs, hover states, secondary buttons |
| `--border` | `rgba(237, 237, 237, 0.08)` | `rgba(31, 27, 22, 0.09)` | Quiet 1px hairlines & ruled dividers |
| `--border-strong` | `rgba(237, 237, 237, 0.16)` | `rgba(31, 27, 22, 0.17)` | Emphasized control boundaries |
| `--ink` | `#ededed` | `#1f1b16` | Primary readable text (>= 12:1 contrast) |
| `--secondary` | `#a5a5ab` | `#564e44` | Secondary body copy (>= 4.5:1 contrast) |
| `--mute` | `#8e8e95` | `#6b6257` | Meta labels & timestamps (>= 4.5:1 on `--bg`/`--surface`) |
| `--amber` | `#e5a038` | `#a66106` | Active focal marker, today indicator, due cues |
| `--emerald` | `#4cc38a` | `#15803d` | Independent mastery & verified saves |
| `--danger` | `#e5484d` | `#b91c1c` | Overdue / failed / destructive reset actions |

## 2. Typography & Measure

- **Primary Sans**: `IBM Plex Sans` (`400`, `500`, `600`, `700`) via `@fontsource/ibm-plex-sans`.
- **Telemetry Mono**: `IBM Plex Mono` (`400`, `500`, `600`) with `font-variant-numeric: tabular-nums` on every counter, date, task fraction, and timer digit.
- **Scale & Wrapping**:
  - Hero Display: `clamp(2.25rem, 4vw, 3.25rem)`, weight `500`, tracking `-0.025em`, `text-wrap: balance`.
  - Page `<h1>`: `24px–28px`, weight `500`, tracking `-0.015em`.
  - Body prose measure capped at `max-w-[65ch]`, sentence case headings (no shouty all-caps headers).

## 3. Nested Radii, Density & Structural Rules

- **Nested Radii**: `16px` outer logbook panels (`.logbook-panel`), `12px` cards (`.logbook-card`), `8px` interactive inputs/buttons, `4px` 75-day grid cells (`ProductiveDayCell`).
- **Dividers over Card Soup**: Use `divide-y divide-desk-border` hairline lists inside panels rather than nested card-in-card rectangles.
- **Sticky Rail + Skip Link**: `256px` fixed sidebar (`h-screen`) on desktop, off-canvas drawer on `< lg` with `>= 44px` touch targets, `<a href="#main-content">` keyboard skip link, `aria-current="page"` active nav highlight, and dedicated `not-found.tsx`.
- **Signature Visuals**: `.bg-graph-cell` subtle `8px` grid inside productive-day cells only; `.bg-exam-hatch` diagonal hatch reserved strictly for the **3–9 Dec 2026 College Examination Break**.

## 4. Accessibility & Motion

- **Focus Rings**: `2px solid var(--amber)` with `2px` offset (`:focus-visible`) on all interactive controls, inputs, links, and modal/drawer actions.
- **Motion**: Crisp `150ms cubic-bezier(0.22, 1, 0.36, 1)` press & hover feedback; `@media (prefers-reduced-motion: reduce)` collapses transitions/animations immediately.
- **Responsive Breakpoints Verified**: `390px` (mobile cards/stacked controls), `768px` (tablet grids), `1024px` (drawer/compact workspace), `1440px` (`max-w-[1320px]` desktop).
