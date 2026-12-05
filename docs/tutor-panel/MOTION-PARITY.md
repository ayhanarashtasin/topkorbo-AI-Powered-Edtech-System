# Tutor panel motion: side by side with the student panel

The brief: "when i move dashboard to community it should as like as student pannel … every page
changes, button changes motion exactly like student pannel."

The tutor panel doesn't copy the student motion: it runs the same engine
(`client/src/utils/studentMotion.js`) in the same persistent shell, with the same sidebar
component. This page records the measured proof and the four places where the two panels
differed, all of which are now fixed.

## How it was measured

`motion-compare.cjs` runs Playwright in Chromium against a mocked API. It performs the same
interactions as a student account and as a teacher account and records:

- **Page changes**: every Web Animation that moves or fades something (transform, opacity,
  clip-path, translate, scale), split into the page that leaves and the page that arrives,
  with duration, delay and easing.
- **The sidebar**: the pill's clip-path frame by frame, the rail marker and the icon pop.
- **Presses**: the computed `scale` while a button is held, and its `scale` transition.

The exit rows below also include the earlier page's entrance animations, which are still
attached when the page leaves (they hold their end state). The values are the same on both
sides.

## Result

| Interaction | Student | Teacher |
| --- | --- | --- |
| Dashboard → Community: page leaves | cards 180 ms `cubic-bezier(0.55, 0, 1, 0.45)` (power2.in), whole view nudged in the same 180 ms | same |
| Dashboard → Community: page arrives | 200 ms fade | same |
| Dashboard → Community: sidebar | rail marker 450 ms `cubic-bezier(0.34, 1.46, 0.64, 1)` (back.out); icon pop 420 ms, same curve | same |
| Community → Study routine: page leaves | header 144 ms `cubic-bezier(0.42, 0, 1, 1)`, cards 180 ms power2.in | same |
| Community → Study routine: page arrives | 160 ms and 200 ms fades | same |
| Sidebar pill glide | lead edge 360 ms, trail edge 550 ms, cross axis 450 ms (shared `moveLiquidPill`) | same code and constants. The measured end differs by under one frame: 530 vs 540 ms, 510 vs 500 ms |
| Press, the same Community button | no scale (as students have it) | same |
| Press, the panel's main action button | `.ct-btn` 0.975, `scale 160ms` (0.22, 1, 0.36, 1) | `.tp-btn` 0.975, `scale 160ms` (0.22, 1, 0.36, 1) |
| Page arrival cards (tutor pages) | 700 ms `cubic-bezier(0.16, 1, 0.3, 1)` (expo.out); stats 820 ms back.out | same values on tutor cards, stats, headers (`motion-check.cjs`) |
| Reduced motion | no movement, fades only | same (`reduced-motion.cjs`, 9/9) |

## What differed, and the fixes

1. **Shared student pages looked different to tutors.** Community, Study routine, Reading
   books, Question bank, Mock test, Practice history, Battle, Support and Settings are student
   pages that also appear in the tutor sidebar. Their styling was scoped to
   `data-student-panel`, which tutor accounts never get (an existing test on `main` requires
   that). On Community, 99 of 104 elements differed for a teacher, starting with the font.
   - Fix: the student rules for those pages also apply under `data-tutor-panel` (176 selectors
     in `student-nousa.css` and `reader-nousa.css`). Student-only pages are unchanged.
   - Measured with `style-diff.cjs`: every shared page now renders identically, with 0
     elements differing. Settings differs only where its content differs (the Appearance
     choice is student-only by design).
2. **Buttons pressed differently on shared pages.** A tutor-wide press rule scaled every button
   in the page area, while students only get the press on specific controls. That rule now
   applies only inside tutor pages (`.tp-page`, `.cc-page`, `.pv-layout`), so Community
   presses exactly as it does for students.
3. **The main action button used the other press.** `.tp-btn` was modelled on `.ct-btn` but
   pressed to 0.965 over 200 ms, the values of the student's smaller controls. It now matches
   `.ct-btn`: 0.975 over 160 ms, with the same colour and shadow timings.
4. **The dashboard header left on its own.** Leaving the student dashboard moves the cards and
   the view (180 ms), and its masthead travels with the view. The tutor dashboard header also
   ran a separate 144 ms header exit. The engine's header list now skips the tutor dashboard
   header, so leaving either dashboard looks the same. Other tutor pages keep the header exit,
   as Community, Contests and Study routine do for students.

## Scripts

- `motion-compare.cjs`: the table above
- `motion-check.cjs`: the sidebar persists and the pill glides on every tutor step
- `exit-targets.cjs`: which elements leave, and how
- `style-diff.cjs`: shared pages compared element by element
- `reduced-motion.cjs`: no movement with reduced motion on

They live in the session's harness folder and run against the Vite dev server with the mocked
API.
