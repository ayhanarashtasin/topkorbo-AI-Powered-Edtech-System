# Tutor panel: ui-ux-pro-max redesign and consistency pass

The last design phase, after motion parity, unslop and the Apple HIG fixes. Run with the
**ui-ux-pro-max** skill against the design system it generated in phase 0
(`design-system/topkorbo-tutor/MASTER.md`, kept, not regenerated). The aim the brief set: every
tutor page laid out the same way.

## Searches run

One intent per query. Each result was checked for fit before use. Nothing was persisted.

| Query | Domain | Top result | Used |
| --- | --- | --- | --- |
| `wizard stepper progress` | ux | Progress indicators: "Step 2 of 4 indicator" | Yes: every wizard step shows "Step n of 3 · name" in the same row above the title |
| `data table responsive mobile` | ux | Table handling: horizontal scroll or card layout | Yes: the contest table keeps its scroll wrapper, and the dashboard and proctor lists are cards on phones |
| `file upload dropzone` | ux | **No match** | Retried as `uploads`: off-topic (map pop-up XSS). Treated as no verified guidance: the drop zones follow the HIG fixes (keyboard reachable, focus ring, press state) |
| `empty state first use` | ux | Empty states: helpful message and action | Checked: each tutor empty state says what goes there and offers the next action |
| `consistent page header layout` | ux | Font size scale; active nav state | Yes: one type scale and one header pattern, sidebar active state from phase 1 |
| `skeleton loading feedback` | ux | Loading indicators with `aria-busy`; content jumping | Kept: the dashboard skeleton mirrors the page and reserves its space |
| `video call controls` | ux | Auto-play video: prefer click-to-play, pause, captions | Checked: a live class starts only when the teacher presses Start; nothing auto-plays |
| `bulk actions review queue` | ux | Bulk actions; brief confirmation messages | Checked: Proctoring flags reviews a student's snapshots in bulk; join requests stay per row (an "Accept all" is a possible follow-up); deletes and reviews confirm in place or with a short toast |
| `rerender memo list` | stack: react | `React.memo` only where measured; stable keys | Nothing memoised without a measured cost. Index keys remain in the option and tag editors, whose inputs are fully controlled and hold no per-row state |

## The layout contract (measured)

`layout-metrics.cjs` (Playwright, mocked API) measured every page for teacher and mentor accounts
at 1440×900, 390×844, 375×667, 768×1024 and 844×390.

| | Top-level pages | Wizard steps and Proctoring flags |
| --- | --- | --- |
| Title left edge | 284 px (desktop), 16 px (phone) | same |
| Title top, desktop | 28 px | 68 px: one 32 px wayfinding row (step, back link or breadcrumbs) + 4 px |
| Title top, phone | 74 px | 122 px: the wayfinding row is 40 px under a finger |
| Title size | 35.5 px desktop, 28 px phone, one `h1` | same |

After the pass, every page at every size had no horizontal overflow, no visible text under 12 px,
and no control under 28 px with a mouse or 40 px under a finger.

## What changed

1. **Question bank step.** Its overrides lived in a stylesheet the page never imports, so they
   only applied after visiting another wizard step. On a direct load or refresh the content sat
   in a centred column with uppercase 10.9 px labels. On phones the student Mock Test rule that
   zooms a fixed 800 px layout down to 0.44 shrank the text to about 7 px. The overrides now
   load with the page, the zoom is off, and on phones the stepper runs across the top with a
   line from dot to dot and the cards take one column.
2. **One wayfinding row.** A back link and the step label share one row
   (`.tp-head__nav`). The row is 32 px tall (40 px under a finger) whether it holds a step, a
   back link or breadcrumbs, so the title doesn't jump between wizard steps (it moved 26–40 px
   before).
3. **Header alignment.** The title block is pinned to the top of the header
   (`.tp-head__copy`). A tall item on the right, like the "Classes this week" card on Live
   classes, no longer pushes the title down 33 px.
4. **Overflow guard.** `.tp-page__inner` is one `minmax(0, 1fr)` column, so a wide child can't
   push a page sideways. This fixed the dashboard on phones (a section note that wouldn't wrap)
   and the question bank.
5. **Same inset everywhere.** Upload had no top inset on phones (title 16 px higher than
   elsewhere). Proctoring flags kept a 20 px card inset on its header after the header stopped
   being a card, and switched its page padding at 860 px instead of the kit's 768 px.
6. **Touch targets.** Under `pointer: coarse` these are now 40–44 px: dashboard Accept/Decline,
   the layout toggle, sort and search; Upload's remove-option buttons, recent-card actions,
   add-tag buttons and option inputs; Proctoring breadcrumbs, buttons and search; and the
   back link.
7. **Small fixes.** Upload's type badge is 12 px. The whole dashboard search field takes the
   click, not just its line of text. On the proctor contest cards the figures share one line
   when a label wraps.

## Pre-delivery checklist (`references/pro-rules.md`)

The Process items:

- [x] Ran only searches relevant to the interface
- [x] Reviewed quick-reference §1–§3 (accessibility, touch, performance) as the final pass
- [x] Tested at 375 px and in landscape (844×390)
- [x] Reduced motion: the HIG phase checked every branch. Text scaling: the layout follows
      browser zoom and rem-based type.
- [ ] Dark mode: **not applicable yet**. The tutor panel is light only (`color-scheme: light`);
      a dark tutor theme is deferred.
- [x] Touch targets ≥ 44 px for primary controls (40 px minimum for small controls) under a
      finger. Web pages have no native safe-area chrome.

The rest:

- [x] Visual quality: no emoji icons; one icon family (Lucide); semantic `--tp-*` tokens, no
      per-page colours; pressed states scale without shifting layout
- [x] Interaction: press feedback on every control; disabled states are visible and
      non-interactive; focus order follows the visual order; the photo viewer's arrows have
      button and keyboard alternatives
- [x] Layout: 4 px rhythm; one 1280 px content column; paragraph measure capped at 68ch; nothing
      hidden behind the sticky phone bar
- [x] Accessibility: decorative icons are `aria-hidden`; icon buttons have names and
      pressed/expanded state; fields have labels; errors sit next to the field; colour is never
      the only signal

## Not changed, on purpose

- **Index keys in option and tag editors.** Their inputs are controlled and the rows hold no
  local state, so stable ids would add code without fixing a visible problem.
- **The student Mock Test zoom-down** stays on the student page. Only the tutor copy reflows.
