# Tutor panel — motion parity, unslop, HIG audit, redesign

Branch: `feat/tutor-panel-nousa`.

"Tutor panel" is the sidebar shell for non-student accounts. The primary role is `teacher`
(the product's "Guest Tutor"): it owns upload question, the contest wizard and cheating verify,
and those pages redirect when `role !== 'teacher'`. The `tutor` role (the product's "Guest
Mentor") shares dashboard, live class and the teacher portal; without Mentor Pro its locked items
route to `/pricing`, which stays outside the shell (plain View Transition, same as students).
Admin keeps its own shell.

## Pages and every in-page state

| # | Page | Route | States to cover (audit + screenshots) |
|---|------|-------|---------------------------------------|
| 1 | Tutor dashboard | `/dashboard` | loading skeleton · error · ready (command bar, pending requests, cohort weak spots, roster) · announcement composer · dossier drawer (+ submissions) · teacher upcoming-contest rail · mentor variant without rail |
| 2 | Upload question | `/upload-question` | MCQ · written (CQ) · tags · AI question helper · AI solution helper · AI rubric helper · math keyboard · recent questions · edit modal · solution viewer · delete confirm · toast |
| 3 | Live class | `/mentor/live-class` | schedule form · student picker · upcoming sessions · history filter (all / completed / cancelled) · cancel dialog · error · in-call room |
| 4 | Become a teacher | `/teacher` | loading · application form · pending · approved · rejected · inline messages |
| 5a | Contest setup | `/make-contest-question` | my contests list · create form · contest questions modal |
| 5b | Details saved | `/make-contest-question/next` | checkpoint |
| 5c | Add questions | `/make-contest-question/next-two` | method chooser (new / question bank) · new-question composer · AI helpers · math keyboard · confirmed list |
| 5d | Pick from bank | `/make-contest-question/choose-qbank` | subjects · chapters and topics · question selection |
| 5e | Review | `/make-contest-question/confirm` | review and publish |
| 6 | Cheating verify | `/cheating-verify` | loading · error · contest list (search, status filter) · student list (search, filter) · student evidence (snapshots, lightbox, note, decision) · batch actions · delete confirm |

Motion parity covers every tutor sidebar destination: dashboard, community, question bank, mock
test, upload question, live class, teacher portal, battle, contests (wizard), cheating verify,
IELTS teacher, support, settings.

## Guardrails
- The student panel is a regression target. Shared surfaces: `Dashboard.css` (global import),
  `.mc-*` classes and `--mc-*` tokens (My Class), `LiveClassPages.css` (student live class),
  `MockTest.css` (imported by choose-qbank), `UploadQuestion.css` / `AiQuestionHelper.css`
  (imported by next-two). Every tutor visual rule is scoped to `html[data-tutor-panel="true"]` or
  to tutor-only class names. Student screenshots are diffed after each phase.
- Only the motion layer of `student-nousa.css` is widened to the tutor root. Dark tokens stay
  student-only and the tutor root is pinned to `color-scheme: light`. The Appearance selector
  stays student-only (`App.theme.test.jsx` asserts it).
- Keep the brand: Nousa warm stone + terracotta + Urbanist, the student panel's system. Any
  palette from the design-system search is reconciled back to the `--ns-*` tokens.
- CSS first. In JSX change only emoji, copy, inline style → class, wrapper structure and a11y
  attributes. Logic stays as it is; these pages have no tests.

## Phase 0 — Setup and baseline
- [x] Branch created
- [x] Client tests baseline: 152 pass, 6 fail (MockTest, MockTestExam, useExamSession — pre-existing)
- [x] Minimal Playwright harness: token + role in localStorage, mocked mount endpoints, stubbed
      health/socket; `teacher` session for upload, wizard, cheating verify; `tutor` for the mentor
      dashboard variant
- [x] "Before" screenshots: all tutor states above + student `/dashboard`, `/my-class`,
      `/student/live-class`, `/mock-test`

## Phase 1 — Motion parity with the student panel
- [x] `studentMotion.js`: panel role, tutor shell routes, exact active-tab mapping
      (`/mentor/live-class`→live-class, `/teacher`→teacher, `/upload-question`, `/make-contest-question/*`,
      `/cheating-verify`, `/ielts-teacher` + 4 children), route order mirroring the tutor sidebar,
      wizard step order (setup → next → next-two → choose-qbank → confirm), `[data-ns-card]` /
      `[data-ns-head]` stage hooks, tutor primary button in the magnetic CTA set
- [x] `App.jsx`: persistent shell + `data-tutor-panel` for tutor accounts, prefetchers, scroll reset
      on the element that really scrolls, switchers mounted
- [x] `Sidebar.jsx`: active state from `activeTab` only, so the pill glides on frame 0
- [x] `student-nousa.css`: motion layer widened (glide pills, marks, press spring, view-transition
      keyframes, reduced motion); tutor root pinned light
- [x] Remove page-level theme toggling (`Dashboard.jsx`); every tutor page fits the stage
- [x] (with Phase 2) Tabs and segmented controls in tutor pages get `role="tablist"`/`tab` + `aria-selected`
      (or `aria-pressed`) so the liquid pill applies and screen readers get the state
- [x] Tests for tutor routes/attributes; browser check of pill glide, 180 ms exit, 700 ms enter

## Phase 2 — Unslop (unslop skill, CC BY 4.0 by Damir Sokolovsky)
- [x] Audit every state against `signs.md` → `docs/tutor-panel/UNSLOP-AUDIT.md`
- [x] Direction (product, character, world, moments, signature) from the existing brand
- [x] Design-system input from ui-ux-pro-max (`--design-system --persist`) feeding a shared kit
      `client/src/styles/tutor-nousa.css` (page shell, header, section, card, stepper, segmented,
      buttons, fields, chips, states, tables), so the passes write into kit classes once
- [x] Nine passes across all pages in order: spacing, color, icons, copy, type, layout, details,
      visuals, motion

## Phase 3 — Apple design audit and fixes
- [x] Load HIG references from `.design-rules/` (always-load set + sidebars, buttons, modality,
      sheets, alerts, entering-data, text-fields, lists-and-tables, loading, feedback, motion, charts,
      writing) and the apple-design skill (motion, response, reduced motion, typography)
- [x] Five-lens audit per page → `docs/tutor-panel/HIG-AUDIT.md`
- [x] Fix every Critical, High and Medium finding; log each fix in the report

## Phase 4 — UI/UX Pro Max redesign
- [x] Supplemental searches (wizard/stepper, data table, upload dropzone, video call, review queue,
      React stack) and the pro-rules pre-delivery checklist
- [x] Redesign refinements per page on top of the kit
- [x] Consistency pass: one header pattern, content width, paddings, buttons, states, mobile

## Phase 5 — Verification and delivery
- [x] `vite build`, `eslint` on changed files, `vitest` (no new failures)
- [x] Playwright "after" screenshots (tutor + student regression), transition checks, console errors
- [x] Code review and ponytail review
- [x] Commit each phase on the branch; summary with links to the reports

## Results

- Phase 3: `docs/tutor-panel/HIG-AUDIT.md`. Every Critical (5), High (4) and Medium (7) finding
  fixed. One Low is deferred and one kept for motion parity, each with its reason.
- Phase 4: `docs/tutor-panel/REDESIGN.md`. Layout measured on every page at five viewport sizes;
  titles, insets and wayfinding rows match.
- Phase 5:
  - `vite build` passes.
  - ESLint: no new findings in changed files. What remains (setState in effects, unused `_` and
    `setUser`) was already on `main`.
  - Vitest: 157 pass, 6 fail. The same 6 MockTest/useExamSession failures as the baseline.
  - Playwright against the mocked API: inline errors 6/6, reduced motion 9/9 (plus a control
    run), a keyboard walk of 12 views at two sizes, heading order on 9 pages, the skip link,
    layout at 200% zoom.
  - Also 27/27 dialog and keyboard checks; motion parity for
    teacher, mentor and student (sidebar persists, pill glides on every step); all deeper states
    load without errors; a student dialog (contest registration) still opens and closes through
    the shared `ModalDialog`.
- Code review (`.agents/skills/code-reviewer`), steps 3–4 logic:
  - No Critical findings.
  - `ModalDialog` ignores a stale `close` event: effects run twice in development, which
    otherwise closed every dialog as it opened. Fixed before commit.
  - Messages raised while a dialog is open now render inside it, because toasts sit below the top
    layer.
  - The dossier drawer ignores keys meant for a dialog opened inside it.
- Ponytail review: the touch-target rules added in step 4 were merged into one block per file,
  and a rule that restated an existing height was removed. Lean otherwise; the new shared pieces
  are `ConfirmDialog` (56 lines) and `focusInvalidField` (15 lines), and both replace
  per-page copies.
- Follow-up pass after review:
  - **Dark appearance:** tutor pages follow the system appearance like the student panel.
  - **Contrast:** a scan is clean in light and dark, teacher and mentor, English and Bengali.
  - **Shared student pages** (Community, Study routine, Reading books, Question bank, Mock test,
    Practice history, Battle, Support, Settings) render for tutors exactly as for students.
  - **Motion:** a side-by-side comparison with the student panel (`MOTION-PARITY.md`) matches
    on every measured value.
  - **Accept all** for join requests.
  - **Toasts:** tutor error toasts stay 8 s.
  - **Bengali:** verified in the browser. Live classes, the dashboard's stats bar, join
    requests, roster, weakest chapters, student drawer and announcement composer were
    English-only and are now translated, with the shared attachment picker and viewer and the
    contest timezone list. A scan of every tutor route finds only user data, acronyms and
    server messages left in English.
