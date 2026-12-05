# TopKorbo Tutor — design system (master)

Generated with the **ui-ux-pro-max** skill (`search.py --design-system`, density 7, motion 3,
variance 3) and reconciled with the brand the student panel already ships (Nousa tokens in
`client/src/styles/student-nousa.css`). Page overrides live in `pages/` when a page needs one.
Implementation: `client/src/styles/tutor-nousa.css` (the `tp-` kit).

## What the search returned, and what we kept

| Area | Search result | Decision |
|------|---------------|----------|
| Style | Minimalism & Swiss Style — functional, grid-based, high contrast, clear type hierarchy | **Kept.** Matches a teacher's working tool and the Nousa system |
| Accessibility | contrast 4.5:1, keyboard, visible focus, reduced motion | **Kept** as the floor |
| Effects | subtle hover 200–250 ms, smooth transitions, sharp shadows if any | **Kept** (hover 200 ms, press 200 ms) |
| Motion | Subtle scroll reveal, 300–400 ms, small y offset | **Superseded** by the student-panel engine (exact parity was required): 180 ms exit, 700 ms enter, card stagger, liquid pills |
| Pattern | Product demo + features (landing page) | **Not applicable** — this is an app workspace |
| Colour | Teal `#0D9488` primary, orange CTA, mint surfaces | **Rejected** — off-brand. Nousa warm stone neutrals + terracotta pencil accent |
| Type | Plus Jakarta Sans (first run: Baloo 2 + Comic Neue, kids) | **Rejected** — Urbanist is the brand face across the student panel |

## Tokens (aliases of the Nousa ramp)

| Role | Token | Value | Contrast |
|------|-------|-------|----------|
| Page | `--tp-bg` | `#f1efe9` | — |
| Surface (cards) | `--tp-surface` | `#fcfbf8` | — |
| Recessed (inputs, rows) | `--tp-recess` | `#f5f3ee` | — |
| Primary text | `--tp-ink` | `#1b1a17` | 16.9:1 on surface |
| Secondary text | `--tp-ink-2` | `#3a3833` | 11.3:1 |
| Muted text | `--tp-muted` | `#66635b` | 5.9:1 |
| Hairline | `--tp-line` / `--tp-line-2` | ink at ~9% / ~15% | — |
| Control border | `--tp-control-line` | `#8f8376` | 3.5:1 (UI ≥ 3:1) |
| Accent ink (links, selected text) | `--tp-accent` | `#944f23` | 6.1:1 |
| Margin mark (decorative, = sidebar rail) | `--tp-mark` | `#c97d4b` | never behind text |
| Data bars and meters | `--tp-bar` | `#b86c3c` | 3.61:1 on track, 3.87:1 on cards |
| Primary action | `--tp-action` / hover | `#7b472f` / `#643725` | white text 7.6:1 |
| Selection tint | `--tp-selection` / ink | `#ead3bf` / `#43291f` | 9.8:1 |
| Good / warn / bad | `--tp-good` `--tp-warn` `--tp-bad` | `#1b7044` `#875400` `#b3302a` | ≥ 5.1:1 |

Radii: controls 9 (`--ns-r-sm`), inputs and rows 12, cards 16, panels 20. Nested radius = outer − padding.

**Dark appearance.** Follows the system like the student panel, using the same Nousa dark ramp.
The tutor-only tokens switch to: accent `#f4b88f`, bar `#e29b6a`, selection `#493124` with
`#f2ebe2`, action `#884a2f` (hover `#9c5838`), good `#9ad5ac`, warn `#f4cc86`, bad `#ffaba0`,
danger `#863e37`, good-solid `#2e6b46`. Solid fills that carry text use `--tp-danger` and
`--tp-good-solid`, never the status colours.

**Shared student pages** in the tutor sidebar (Community, Study routine, Reading books, Question
bank, Mock test, Practice history, Battle, Support, Settings) use the student rules unchanged.
Tutor rules stay inside tutor pages (`.tp-page`, `.cc-page`, `.pv-layout`).

## Type (Urbanist, tabular figures)

| Use | Size / line | Weight |
|-----|-------------|--------|
| Page title | clamp(28px → 36px) / 1.12, −0.02em | 600 (one per page) |
| Section title | 17px / 1.3 | 600 |
| Body | 14px / 1.5 | 400 |
| Secondary, captions | 13.5px / 1.45 | 400 |
| Labels, meta | 12.5–13px / 1.4 | 500, sentence case, no tracking |
| Figures | 26–30px / 1 | 600, tabular |
| Buttons | 14px | 600 (matches student `.ct-btn`) |

## Layout

- Shell: persistent sidebar (252 px / 80 px rail) + stage. Every tutor page uses the same
  skeleton: `.dashboard-container > main.dashboard-main > .tp-page > .tp-page__inner`.
- `.tp-page`: scroll container, padding 28 / 32 / 56 (mobile 16 / 16 / 40).
- `.tp-page__inner`: max-width 1280, grid, 24 px between sections.
- `.tp-head`: title + one-line subtitle on the left, at most one primary and one secondary
  action on the right. The title block is pinned to the top of the header, so a tall item on the
  right never moves the title.
- Wayfinding row: wizard steps and Proctoring flags put one row above the title: the step
  ("Step n of 3 · name"), a back link plus the step (`.tp-head__nav`), or breadcrumbs. It is
  32 px tall (40 px under a finger) whatever it holds, so the title sits at the same height on
  every step: 28 px from the top on top-level pages and 68 px under a wayfinding row (74 px and
  122 px on phones).
- `.tp-page__inner` is one `minmax(0, 1fr)` column: no child can push a page sideways.
- Page inset steps at 768 px only (28/32/56 → 16/16/40). Pages with their own scroller match it.
- Reused student layouts reflow on phones; the student Mock Test zoom-down never applies to a
  tutor page.

```
regular ≥ 1024                                  compact < 768
┌────────┬──────────────────────────────────┐    ┌───────────────────┐
│ side-  │ Eyebrow                          │    │ ☰  TopKorbo       │
│ bar    │ Page title            [2nd][1st] │    ├───────────────────┤
│        │ subtitle                         │    │ Eyebrow           │
│        │ ┌ section card ────────────────┐ │    │ Page title        │
│        │ │ title              meta      │ │    │ subtitle          │
│        │ │ content                      │ │    │ [1st action]      │
│        │ └──────────────────────────────┘ │    │ ┌ card ─────────┐ │
│        │ ┌ card ──────┐ ┌ card ────────┐  │    │ └───────────────┘ │
└────────┴──────────────────────────────────┘    └───────────────────┘
```

## Components (`tp-` kit)

`tp-btn` (`--primary`, `--secondary`, `--ghost`, `--danger`, `--sm`), `tp-card`, `tp-card__head`,
`tp-chip` (`aria-pressed`), `tp-segmented` (`role="tablist"`), `tp-field`, `tp-badge`
(`--good`, `--warn`, `--bad`, `--neutral`), `tp-stat`, `tp-table`, `tp-empty`, `tp-steps`.

Shared React pieces: `ModalDialog` (native `<dialog>`: Escape, focus containment, focus return),
`ConfirmDialog` (title names the object, verb on the button, no default button, errors inside),
`FieldError` + `useFieldErrors` (message under each failed field, `aria-describedby`), and
`focusInvalidField`. Text never sits on `--tp-mark`: selected states use the selection tint.

## Signature

The margin mark: a 3 px `--tp-mark` rule on the left edge for the current wizard step, the open
form section and rows that need action. It echoes the sidebar rail marker. Nowhere else.

## Motion

Student engine only (no page-level keyframes): stage exit/enter, card stagger via `data-ns-card`,
header exit via `data-ns-head`, liquid pills on `role="tablist"` / `aria-pressed` groups, icon pop,
magnetic primary buttons (`.tp-btn--primary`). Press scale 0.965 on controls, 0.985 on cards.
Hover is a colour or surface step; cards may lift 2 px on fine pointers. No loops except
spinners, skeletons and real live indicators.

## Pre-delivery checklist

- [x] No emoji as icons; one icon set (react-icons `lu`, Lucide), 16–18 px, stroke 1.75
- [x] cursor pointer on clickable elements; hover 150–300 ms
- [x] Text contrast ≥ 4.5:1, control borders ≥ 3:1, focus ring visible
- [x] prefers-reduced-motion respected
- [x] Responsive at 375, 768, 1024, 1440 (and 844×390 landscape), measured in
      `docs/tutor-panel/REDESIGN.md`
- [x] Text ≥ 12 px; targets ≥ 28 px with a mouse, 40–44 px under a finger
