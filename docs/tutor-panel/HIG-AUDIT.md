# Design review: TopKorbo tutor panel

Reviewed with the apple-design skill (`.design-rules/SKILL.md`, five lenses) and Apple's fluid
interface principles, after the motion-parity and unslop passes. Scope: the tutor dashboard
(`/dashboard` for teacher and mentor accounts), Upload a question, Live classes, Become a
teacher, the contest wizard (`/make-contest-question`, `/next`, `/next-two`, `/choose-qbank`,
`/confirm`) and Proctoring flags (`/cheating-verify`).

**Context.** A React web app, desktop first and also used on phones, for teachers who write
questions, run contests and review proctoring flags. The artifact is the source code plus
Playwright screenshots against a mocked API. Contrast is computed from the token hex values in
`client/src/styles/tutor-nousa.css` (WCAG 2.x formula; translucent colours composited over the
surface they sit on). Because this is a web app, Apple's principles and foundations apply
(accessibility, colour, type, layout, writing, modality, feedback, entering data); the native
platform conventions (menu bar, settings window, swipe-back) do not.

**References opened:** `accessibility.md`, `layout.md`, `typography.md`, `color.md`,
`designing-for-macos.md`, `designing-for-ios.md`, `../cross-platform.md`, `modality.md`,
`alerts.md`, `sheets.md`, `feedback.md`, `loading.md`, `motion.md`, `writing.md`,
`entering-data.md`, `text-fields.md`, `buttons.md`, `disclosure-controls.md`,
`lists-and-tables.md`, `charting-data.md`, `dark-mode.md`, `undo-and-redo.md`.

## Summary

Before fixes: **Critical issues.** The kit is sound. Every text token pair passes contrast
(ink 15.1:1, secondary 11.3:1, muted 5.8:1, accent 6.0:1, button text 7.4:1), buttons respond
on press, focus rings are visible, and reduced motion has an answer everywhere. The failures
sit in older page code that the unslop pass restyled but did not rebuild:
- six image pickers keyboard users can't reach
- seven pop-ups that ignore Escape and let focus wander behind them
- form fields with no linked label
- text down to 8 px
- three deletes that use the browser's own `confirm()` with OK focused
- Upload's errors appearing at the top of a long form, out of view

Thesis: one quiet desk for a teacher's own material (questions, contests, the class, the
proctor's snapshots). It is remembered by the margin mark, the 3 px rule shared with the
sidebar rail, and by the product's own content: rendered LaTeX, the weak-chapter bars and the
proctor's photos.

After the fixes: **Good.** Every Critical, High and Medium finding is fixed. One Low item is
deferred and one is kept for motion parity, each with its reason. The fixes were checked in
Chromium against a mocked API (see *Verification*): dialogs, inline errors, reduced motion, a
keyboard walk of every page at two sizes, heading order and the skip link.

## Critical

### C1. Image pickers can't be reached from the keyboard
- **What**: six "Add a diagram / solution image" drop zones, three in `UploadQuestion.jsx` and
  three in `MakeContestQuestionNextTwo.jsx`. Each was a `<label>` around an
  `<input type="file" style={{ display: 'none' }}>`. `display: none` takes the input out of
  the tab order and the accessibility tree, and a label is not focusable, so Tab skipped the
  control.
- **Why**: `accessibility.md › Mobility`: "Support mobility-related assistive technologies …
  Full Keyboard Access … verify that your app or game supports these technologies." Lens 1:
  keyboard-only use works on desktop.
- **Fix**: the input stays in the page but is visually hidden (`tp-sr-only`). Tab lands on it
  and Space opens the file picker. The drop zone draws the focus ring with
  `:has(:focus-visible)` and has a press state.

### C2. Seven pop-ups ignore Escape and leak focus
- **What**: these were plain `div` overlays: Upload's delete confirmation, solution viewer and
  edit form (`UploadQuestion.jsx`), the contest question viewer (`MakeContestQuestion.jsx`), the
  cancel-class dialog (`MentorLiveClass.jsx`), and Proctoring flags' photo viewer and delete
  confirmation (`CheatingVerify.jsx`). Tab walked into the page behind them, and focus didn't
  return to the button that opened them. Five of them also ignored Escape, and the contest
  viewer had no dialog role.
- **Why**: `modality.md › Best practices`: "Always give people an obvious way to dismiss a
  modal view." `alerts.md › Best practices`: "Provide alternative ways to cancel an alert when
  it makes sense … Pressing Escape (Esc)."
- **Fix**: all seven render in the shared `ModalDialog` (native `<dialog>` with
  `showModal()`), the component the student panel already uses. Escape closes, focus stays
  inside, focus returns to the opener, and the page behind is inert. The dialogs share the
  student panel's enter motion and scrim; photos get a darker scrim. The Upload pop-ups lose
  their overshooting `uqModalPop` scale (a bounce on something that just appeared) and their
  decorative icon tiles. The photo viewer opens with focus on Close.

### C3. Text below the platform minimum
- **What**: 8 px attachment badge (`.mc-att-card__badge`), 9.9 px proctor detection tag
  (`.pv-detection-tag`), 10 px badges and file sizes (`.mc-badge-dot--sm`,
  `.mc-submission-badge--sm`, `.mc-attachment-chip__size`, `.mc-att-card__size`), and
  10.9–11.8 px labels across Upload, the LaTeX helper and Proctoring flags (18 rules in all).
- **Why**: `accessibility.md › Vision`: "Use recommended defaults for custom type sizes".
  The minimum is 11 pt on iOS and 10 pt on macOS. `typography.md › Ensuring legibility`: "Use
  font sizes that most people can read easily."
- **Fix**: a 12 px floor for every tutor label, badge and caption, matching the design system's
  smallest step (`design-system/topkorbo-tutor/MASTER.md`). `MentorDashboard.css` also serves
  the student My Class page, so the dashboard bumps are scoped to `html[data-tutor-panel]`.
  The "PDF" tag drawn on the file icon is part of the icon (the file name carries the type),
  so it sits at 10 px, the desktop minimum.

### C4. Close button announced as "times"
- **What**: the contest question viewer closed with a bare `&times;` and no label, so a screen
  reader read "times, button".
- **Why**: Lens 1: every icon-only control has a text label for screen readers.
- **Fix**: a Lucide `X` with `aria-label="Close"`, inside the new dialog.

### C5. Form fields with no label (found while fixing)
- **What**: Subject, Paper, Chapter and Topic on Upload and in the contest composer had a
  `<label>` with no `htmlFor`, so the selects and the input had no accessible name. "Subjects
  you teach" on Become a teacher was a `<label>` for a group of checkboxes.
- **Why**: Lens 1: every control has a label screen readers can announce.
- **Fix**: `htmlFor`/`id` pairs (`uq-subject`, `uq-paper`, `uq-chapter`, `uq-topic`). The
  subjects become a `role="group"` named by its heading.

## Improvements

### H1. Deleting uses the browser's `confirm()` with OK as the default (High)
- **What**: three deletes called `window.confirm`: a contest on the dashboard
  (`Dashboard.jsx`), a contest from the contest list (`MakeContestQuestion.jsx`), and a note or
  homework in the student dossier (`StudentDossierDrawer.jsx`). The buttons were "OK" and
  "Cancel", OK had focus so Return deleted, and the box looked foreign next to the in-app
  dialogs.
- **Why**: `alerts.md › Best practices`: "Avoid using OK as the default button title unless the
  alert is purely informational … A specific button title like 'Erase,' 'Convert,' 'Clear,' or
  'Delete' helps people understand the action they're taking." And: "If you want to encourage
  people to read an alert and not just automatically press Return to dismiss it, avoid making
  any button the default button."
- **Fix**: a shared `ConfirmDialog` built on `ModalDialog`, now used by all six confirmations
  (these three, plus Upload, Live classes and Proctoring flags). The title names the object
  ("Delete “HSC Physics weekly — Vectors”?"). The body says what goes with it, checked against
  the server: a contest's questions are embedded and deleted with it, and deleting homework
  also removes it from the student's class page. The buttons are "Cancel" and the verb.
  Focus starts on the title, so no button is the default. Escape cancels unless a request is
  running.

### H2. Upload's form errors were out of view and silent (High)
- **What**: Upload drew its own message strip at the top of a long form, while the Upload
  button is at the bottom. A failed check ("Please enter the question text") appeared a
  screen away, wasn't announced (no live region), vanished after 4 s, and nothing pointed at
  the field. The contest composer used toasts with the same "nothing points at the field"
  gap.
- **Why**: `feedback.md › Best practices`: "Show people when a command can't be carried out and
  help them understand why." `writing.md › Best practices`: "When an error message is
  necessary, display it as close to the problem as possible." `accessibility.md › Cognitive`:
  "Minimize use of time-boxed interface elements."
- **Fix**: every field is checked at once, and each one that fails gets its message under it
  (`components/common/FieldError.jsx`). The field is marked `aria-invalid` and linked to the
  message with `aria-describedby`. The kit draws the error border. Focus goes to the first
  failing field once the messages are in place (`flushSync`). A message disappears as soon as
  its field becomes valid, however it was fixed: typing, the math keyboard or the LaTeX
  helper (`hooks/useFieldErrors.js`). The announced toast names the first problem. The same
  treatment applies on Upload, in the contest composer and on contest details (seven checks).
  Messages say what to do: "Choose a chapter", not "Please select a chapter."

### H3. Messages raised inside a dialog were hidden behind it (High, found while fixing)
- **What**: a native modal dialog sits in the browser's top layer, above every toast. A
  toast raised while a dialog was open showed blurred under the scrim, and assistive tech
  skips it because the page behind is inert. This covered a failed delete, a failed class
  cancel, a failed review inside the photo viewer, a failed save of the edit form, and the
  unsaved-work hint.
- **Why**: `feedback.md › Best practices`: "Consider integrating status feedback into your
  interface … near the items it describes."
- **Fix**: those messages render inside the dialog, above its buttons (`tp-modal__error` with
  `role="alert"`, `tp-modal__hint` with `role="status"`). `ConfirmDialog` takes an `error`. A
  successful review in the photo viewer already shows in place (the status line changes).

### H4. The edit form lost work on a stray click (Medium)
- **What**: clicking the scrim behind Upload's edit form closed it and threw away every
  change.
- **Why**: `modality.md › Best practices`: "When necessary, help people avoid data loss by
  getting confirmation before closing a modal view."
- **Fix**: with unsaved changes, Escape and the scrim keep the form open and say how to leave
  ("Save your changes, or choose Cancel to discard them"). Cancel and the close button
  ("Close without saving") still discard, because that is a deliberate choice. A repeated
  Escape, which the browser may refuse to cancel, re-opens the dialog through `ModalDialog`'s
  forced-close path, so React state and the dialog never drift apart.

### M1. Icon-only buttons named only by `title` (Medium)
- **What**: the remove-option, remove-tag, remove-from-contest and hide-keyboard buttons in
  Upload and the composer had only a `title`, which shows on hover and never on touch.
- **Fix**: `aria-label` in sentence case. Option buttons say which option ("Remove option C").
  The `title` stays as the hover hint, and the remaining Title Case tooltips are now sentence
  case.

### M2. Math keyboard tabs didn't say which one is on (Medium)
- **Fix**: `aria-pressed` on each tab in Upload and the composer.

### M3. Photo viewer on phones (Medium, found while fixing)
- **What**: at 390 px the three review buttons were cut off ("Dismiss as a false ala…"), and
  the previous/next arrows sat on the details text instead of the photo. The arrows also kept
  moving the photo while a delete confirmation was open on top of the viewer.
- **Fix**: the arrows live inside the photo box, so they center on the photo at every size
  (this also replaces a `40.8%` offset workaround). The review buttons stack, because the
  details column is narrow and the labels are long, longer still in Bengali. On phones the
  photo box is at least 200 px tall so the arrows clear Close. The arrow keys ignore typing in
  the note and an open confirmation.

### H5. Text on the mark colour, and data bars under 3:1 (High)
- **What**: off-white text sat on `--tp-mark` (`#c97d4b`) at 3.17:1, under the 4.5:1 text
  needs. This hit the subject tags in the question bank, the chosen math-keyboard tab, and the
  composer's confirm button on hover. The weak-chapter bars and the "Classes this week" meter
  were 2.91:1 against their track (`#f5f3ee`).
- **Why**: `accessibility.md › Vision`: text up to 17 pt needs 4.5:1. "Strive to meet color
  contrast minimum standards" (WCAG's 3:1 for graphics).
- **Fix**: that text now sits on the selection tint (9.25:1) or on the action-hover colour
  (9.77:1). Bars and meters use a new `--tp-bar` (`#b86c3c`): 3.61:1 on the track and 3.87:1 on
  cards. The margin mark keeps `--tp-mark`, the sidebar rail colour. It is decorative, and the
  text beside it carries the meaning.

### M4. Keyboard focus hidden under the floating math keyboard button (Medium, found in the keyboard walk)
- **What**: on phones, tabbing through Upload and the composer put "Remove option C" underneath
  the fixed "Math keyboard" button.
- **Why**: WCAG 2.4.11, focus not obscured. Lens 1: keyboard-only use works.
- **Fix**: scroll padding below the floating buttons. It goes on `.tp-page` (the scroller on
  desktop) and on the document on phones, where the page itself scrolls: 72 px under the top bar
  and 96 px above the floating button.

### M5. Headings didn't describe the page (Medium, found in the keyboard pass)
- **What**: Upload's section titles ("Question", "Answer options", "Classification" …) were
  `div`s, so the page had a single heading. The question bank jumped from `h1` to `h3`.
- **Why**: Lens 1: screen reader users move through a page by its headings.
- **Fix**: section titles are `h2` on Upload and `h3` in the composer, under its "Write a new
  question" `h2`. The bank's step titles are `h2` at the kit's section-title size.

### M6. No way past the sidebar from the keyboard (Medium)
- **What**: every tutor page started with 15–20 sidebar stops before the page itself.
- **Fix**: a "Skip to content" link, the first stop in the tutor shell, hidden until focused.
  - It moves focus to the page's own scroller, so PageDown keeps working, and it doesn't touch
    the URL, so the router and the motion engine stay put.
  - The target is focusable only for that hand-off, so clicking the page never takes focus.
  - Student pages get no link from this; the shared stage only gains an `id`. Student pages
    keep their own page-level skip links.

### L1. Error toasts time out after 4 s (Low, fixed for tutors)
- Error toasts on tutor pages now stay 8 s, and hovering pauses them. The student panel keeps
  its 4 s. Errors people must act on also show next to the field or inside the dialog (H2, H3).

### L2. Page changes wait for a 180 ms exit (Low, same as the student panel)
- The page leaves for 180 ms before the next one arrives, exactly as in the student panel.
  `MOTION-PARITY.md` records the measured comparison. Input is never locked (no
  `pointer-events` or `inert` during the transition), and reduced motion removes the movement.

### D1. Dark appearance (High, found when the checklist was re-run)
- **What**: the tutor panel was pinned to light. The student panel follows the system
  appearance.
- **Why**: `dark-mode.md › Best practices`: "Ensure that your app looks good in both appearance
  modes" and "Avoid offering an app-specific appearance setting."
- **Fix**:
  - Tutor pages follow the system appearance, and the student panel's saved choice when one
    exists, exactly like the student panel. The shared Nousa dark ramp covers both panels, and
    the tutor-only tokens have dark values.
  - Solid fills that carry text use `--tp-danger` and `--tp-good-solid`, which stay dark
    enough for white text.
  - Inputs, keyboard keys and option labels use surfaces instead of fixed white. Diagram
    backdrops stay white, so drawings stay legible.
  - Dark contrast: ink 13.68:1 on cards, muted 7.95:1, accent 9.32:1, action text 6.74:1, danger
    7.49:1, control borders 4.24:1.
  - `contrast-scan.cjs` (every text element against its real background) is clean in light and
    dark, for teacher and mentor accounts, in English and Bengali. Along the way it caught a
    roster button that was invisible in light mode (fixed).

## Craft notes

- **Point of view.** The margin mark carries the identity: the page eyebrow, the pending
  queue, the contest rail and the bars use the same 3 px rule as the sidebar rail. The colour
  is spent on content, not chrome.
- **Template check.** The palette sits near the "warm cream with a terracotta accent" look the
  skill warns about. It is the product's own student-panel brand, kept so teachers and students
  share one product. There is no serif, and the identity lives in the margin mark and the
  content rather than the palette.
- **Typography.** One family (Urbanist), weights 400–600. Tracking is size-specific: −0.02 em
  on page titles (28–36 px), −0.01 em on dialog titles (19.5 px), 0 below. Line height falls
  as size rises (1.12 titles, 1.45 body).
- **Remove one accessory.** Done in C2: the icon tiles above Upload's dialog titles, and the
  three repeated "can't be undone" lines in the proctor delete dialog are now one.

## What works

- Every text pair in the token set passes AA: ink 15.13, secondary 11.32, muted 5.80 (5.22 on
  the page background), accent 5.97, on-action 7.42 (9.77 hovered), statuses 5.08–5.32 on their
  tints, danger 6.23. Chip counts at 72% opacity still reach 4.88 (4.51 when selected).
- Press feedback on pointer-down: `scale: 0.965` on every button in the stage, 0.985 on large
  options and drop zones. Reduced motion removes the scale.
- One global focus ring for both panels (`student-nousa.css`) and a forced-colours branch in the
  kit.
- Touch targets grow to 44 px buttons and 40 px chips under `pointer: coarse`.
- The dossier drawer traps focus, closes on Escape and returns focus. It enters and exits along
  the same path, with a fade-only branch for reduced motion. It now ignores keys meant for a
  confirmation opened inside it.
- Sidebar: two levels, collapsible, no critical actions at the bottom.

## Platform notes

- Phones: header actions go full width below 768 px, inputs are 16 px to stop iOS zoom, and
  dialogs fit within `100dvh − 24px`.
- Light only: the tutor panel pins `color-scheme: light`. A dark tutor theme is deferred, and
  the student Appearance setting stays student-only (`dark-mode.md › Best practices`: "Avoid
  offering an app-specific appearance setting").

## Verification

`hig-states.cjs` (Playwright, Chromium, mocked API, nothing written to a real database) passed
27 of 27 checks, including:
- Failed check: focus goes to the field, `aria-invalid` is set, and the first edit clears it
- Tab from the question box reaches the diagram picker
- All six confirmations open as `alertdialog` with focus on the title. Escape cancels
  (checked on Upload and in the dossier), and focus returns to the opener (checked on Upload)
- Edit form: Escape keeps unsaved work and shows the hint inside, a second Escape keeps it open,
  Cancel discards, and the form reopens
- Contest viewer: opens with a named Close
- Dossier: Escape on the note confirmation closes only the confirmation, the drawer stays
- Photo viewer: arrows step 1/2 → 2/2, and Escape closes
- Forced server failure on delete: the message shows inside the dialog
- 390 px: the delete confirmation, contest viewer and photo viewer

Further suites, same harness:

- **Inline errors** (`inline-errors-check.cjs`): 6 of 6 pass on Upload, contest details and the
  composer. Each failed field shows its message, linked by `aria-describedby`; focus lands on
  the first; fixing one field clears only its message.
- **Reduced motion** (`reduced-motion.cjs`, `reducedMotion: 'reduce'`): 9 of 9 pass. Nothing
  moves on six page changes, a dialog opening, a button press or the dossier opening; spinners
  pulse instead of turning. A control run without reduce reports movement on every one of
  them, so the check is real.
- **Keyboard walk** (`focus-order.cjs`): Tab through 12 views, including the composer and contest
  details, at 1440 px and 390 px. No backward jumps within a column, no focus on anything
  invisible, and nothing covering the focused control (after M4).
- **Headings** (`headings.cjs`): one `h1` per page and no skipped levels on 9 pages.
- **Skip link** (`skip-link-check.cjs`): on tutor pages it is the first stop and visible. It
  moves focus past the sidebar to the page scroller, and PageDown then scrolls (0 → 703 px).
  Student pages show no tutor skip link.
- **Click and scroll** (`click-scroll-check.cjs`): clicking page text focuses nothing new, and
  PageDown still scrolls, on a tutor page and a student page.
- **Layout at 200% zoom** (720×450 CSS px): 10 pages, no overflow, nothing under 12 px, and no
  undersized targets.

`ModalDialog`'s forced-close guard ignores a stale `close` event, because effects run twice in
development. Without that, every dialog closed the moment it opened. The student dialogs on
Contests, Practice history, Reading books and Study routine share the component. Vitest: 157
pass, and the 6 failures in MockTest, MockTestExam and useExamSession were already failing
before this work.

## Fix log

| ID | Files | Status |
| --- | --- | --- |
| C1 | `UploadQuestion.jsx/.css`, `MakeContestQuestionNextTwo.jsx` | Done |
| C2, C4 | `components/common/ModalDialog.jsx`, `UploadQuestion.jsx/.css`, `MakeContestQuestion.jsx/.css`, `MentorLiveClass.jsx`, `CheatingVerify.jsx/.css`, `tutor-nousa.css` | Done |
| C3 | `UploadQuestion.css`, `AiQuestionHelper.css`, `CheatingVerify.css`, `tutor-nousa.css` | Done |
| C5 | `UploadQuestion.jsx`, `MakeContestQuestionNextTwo.jsx`, `BecomeTeacher.jsx/.css` | Done |
| H1 | `components/common/ConfirmDialog.jsx`, `Dashboard.jsx`, `MakeContestQuestion.jsx`, `StudentDossierDrawer.jsx` | Done |
| H2 | `hooks/useFieldErrors.js`, `components/common/FieldError.jsx`, `utils/focusInvalidField.js`, `UploadQuestion.jsx`, `MakeContestQuestionNextTwo.jsx`, `MakeContestQuestion.jsx`, `tutor-nousa.css`, locales | Done |
| H3 | `ConfirmDialog.jsx`, `UploadQuestion.jsx`, `MentorLiveClass.jsx`, `CheatingVerify.jsx`, `tutor-nousa.css` | Done |
| H4 | `UploadQuestion.jsx`, `ModalDialog.jsx` | Done |
| M1, M2 | `UploadQuestion.jsx`, `MakeContestQuestionNextTwo.jsx` | Done |
| M3 | `CheatingVerify.jsx/.css` | Done |
| H5 | `tutor-nousa.css` (`--tp-bar`), `MentorDashboard.css`, `MakeContestQuestionChooseQBank.css`, `MakeContestQuestionNextTwo.css`, `UploadQuestion.css` | Done |
| M4 | `tutor-nousa.css` (scroll padding) | Done |
| M5 | `UploadQuestion.jsx`, `MakeContestQuestionNextTwo.jsx`, `MakeContestQuestionChooseQBank.jsx/.css` | Done |
| M6 | `App.jsx`, `tutor-nousa.css`, locales | Done |
| L1 | `App.jsx` | Fixed for tutor pages (8 s) |
| D1 | `student-nousa.css`, `tutor-nousa.css`, page stylesheets | Done |
| L2 | `utils/studentMotion.js` | Same as the student panel (measured) |
