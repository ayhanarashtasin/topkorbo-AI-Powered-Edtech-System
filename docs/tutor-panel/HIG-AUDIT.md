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

Before fixes: **Critical issues.** The kit is sound: every text token pair passes contrast
(ink 15.1:1, secondary 11.3:1, muted 5.8:1, accent 6.0:1, button text 7.4:1), buttons respond
on press, focus rings are visible, and reduced motion has an answer everywhere. The failures
sit in older page code the unslop pass restyled but did not rebuild: four image pickers
keyboard users cannot reach, five pop-ups that ignore Escape and let focus wander behind them,
text down to 8 px, and three deletes that use the browser's own `confirm()` with OK focused.

Thesis: one quiet desk for a teacher's own material (questions, contests, the class, the
proctor's snapshots). It is remembered by the margin mark, the 3 px rule shared with the
sidebar rail, and by the product's own content: rendered LaTeX, the weak-chapter bars and the
proctor's photos.

After the fixes below: **Good.** Nothing Critical or High remains; two Low items are deferred
with reasons.

## Critical

### C1. Image pickers can't be reached from the keyboard
- **What**: four "Add a diagram / solution image" drop zones are a `<label>` around an
  `<input type="file" style={{ display: 'none' }}>`. `display: none` takes the input out of
  the tab order and the accessibility tree, and a label is not focusable, so Tab skips the
  control. `UploadQuestion.jsx` (diagram, solution image, CQ solution image per part) and the
  same three in `MakeContestQuestionNextTwo.jsx`.
- **Why**: `accessibility.md › Mobility`: "Support mobility-related assistive technologies …
  Full Keyboard Access … verify that your app or game supports these technologies." Lens 1:
  keyboard-only use works on desktop.
- **Fix**: the input stays in the page but is visually hidden (`tp-sr-only`), so Tab lands on
  it and Space opens the file picker; the drop zone draws the focus ring with
  `:has(:focus-visible)` and gets a press state.

### C2. Five pop-ups ignore Escape and leak focus
- **What**: Upload's delete confirmation, solution viewer and edit form
  (`UploadQuestion.jsx`), the contest question viewer (`MakeContestQuestion.jsx`) and the
  cancel-class dialog (`MentorLiveClass.jsx`) are plain `div` overlays. Escape does nothing,
  Tab walks into the page behind them, and focus is not returned to the button that opened
  them. The contest viewer has no dialog role at all.
- **Why**: `modality.md › Best practices`: "Always give people an obvious way to dismiss a
  modal view." `alerts.md › Best practices`: "Provide alternative ways to cancel an alert when
  it makes sense … Pressing Escape (Esc)."
- **Fix**: all five render in the shared `ModalDialog` (native `<dialog>` with
  `showModal()`), the component the student panel already uses. Escape closes, focus stays
  inside, focus returns to the opener, the page behind is inert, and the dialogs share the
  student panel's enter motion and scrim. The Upload pop-ups lose their overshooting
  `uqModalPop` scale (a bounce on something that just appeared) and their decorative icon
  tiles.

### C3. Text below the platform minimum
- **What**: 8 px attachment badge (`MentorDashboard.css` `.mc-att-card__badge`), 9.9 px
  proctor detection tag (`CheatingVerify.css` `.pv-detection-tag`), 10 px badges and file sizes
  (`.mc-badge-dot--sm`, `.mc-submission-badge--sm`, `.mc-attachment-chip__size`,
  `.mc-att-card__size`), and 10.9–11.8 px labels across Upload, the LaTeX helper and
  Proctoring flags (18 rules in all).
- **Why**: `accessibility.md › Vision`: "Use recommended defaults for custom type sizes" —
  minimum 11 pt on iOS and 10 pt on macOS; `typography.md › Ensuring legibility`: "Use font
  sizes that most people can read easily."
- **Fix**: a 12 px floor for every tutor label, badge and caption. That matches the design
  system's smallest step (`design-system/topkorbo-tutor/MASTER.md`).

### C4. Close button announced as "times"
- **What**: the contest question viewer closes with a bare `&times;` and no label
  (`MakeContestQuestion.jsx`), so a screen reader reads "times, button".
- **Why**: Lens 1: every icon-only control has a text label for screen readers.
- **Fix**: a Lucide `X` with `aria-label="Close"`, inside the new dialog.

## Improvements

### H1. Deleting uses the browser's `confirm()` with OK as the default (High)
- **What**: deleting a contest on the dashboard (`Dashboard.jsx`), deleting a contest from
  the contest list (`MakeContestQuestion.jsx`) and removing a note in the student dossier
  (`StudentDossierDrawer.jsx`) call `window.confirm`. Its buttons are "OK" and "Cancel", OK has
  focus so Return deletes, and it looks foreign next to the in-app dialogs on Upload and Live
  classes.
- **Why**: `alerts.md › Best practices`: "Avoid using OK as the default button title unless the
  alert is purely informational … A specific button title like 'Erase,' 'Convert,' 'Clear,' or
  'Delete' helps people understand the action they're taking." And: "If you want to encourage
  people to read an alert and not just automatically press Return to dismiss it, avoid making
  any button the default button."
- **Fix**: a shared `ConfirmDialog` built on `ModalDialog`. The title names the object, the
  body says what is lost, the buttons are "Cancel" and the verb ("Delete contest", "Delete
  note"), and focus starts on the title so no button is the default. Escape cancels.

### H2. Form errors appear far from the field and vanish after 4 seconds (Medium)
- **What**: Upload's submit checks show a toast ("Add the question text") and stop. The toast
  disappears after 4 s and nothing points at the empty field, which may be a screen away.
- **Why**: `writing.md › Best practices`: "When an error message is necessary, display it as
  close to the problem as possible." `accessibility.md › Cognitive`: "Minimize use of
  time-boxed interface elements."
- **Fix**: a failed check now scrolls to the field, focuses it and marks it
  `aria-invalid`; the toast stays as the spoken announcement. The flag clears as soon as the
  field is edited.

### H3. The edit form loses work on a stray click (Medium)
- **What**: clicking the scrim behind Upload's edit form (and, after C2, pressing Escape)
  closes it and throws away every change.
- **Why**: `modality.md › Best practices`: "When necessary, help people avoid data loss by
  getting confirmation before closing a modal view."
- **Fix**: with unsaved changes, Escape and the scrim keep the form open and say how to leave
  ("Save your changes, or choose Cancel to discard them"). Cancel and the close button still
  discard, because that is a deliberate choice.

### H4. Chart bars and the margin mark fall just under 3:1 (Medium)
- **What**: `--tp-mark` `#c97d4b` on the bar track `#f5f3ee` is 2.91:1; on cards it is
  3.11:1. The weak-chapter values are also printed, so the bars are not the only carrier.
- **Why**: `accessibility.md › Vision`: "Strive to meet color contrast minimum standards"
  (WCAG asks 3:1 for graphics people need to read the content).
- **Fix**: `--tp-mark` → `#c2763f`, the same hue a step darker: 3.18:1 on the track, 3.41:1 on
  cards.

### M1. Icon-only buttons named only by `title` (Medium)
- **What**: the trash and close buttons in the option rows, tag rows and math keyboard of
  Upload and the contest composer have only a `title` (8 buttons). `title` shows on hover and
  never on touch.
- **Fix**: `aria-label` in sentence case; the `title` stays as the hover hint.

### M2. Math keyboard tabs don't say which one is on (Medium)
- **What**: the keyboard dock tabs (Basic, Greek, Calculus …) change style when chosen but
  expose no state (`UploadQuestion.jsx`, `MakeContestQuestionNextTwo.jsx`).
- **Why**: Lens 1: state is never carried by colour alone.
- **Fix**: `aria-pressed` on each tab.

### L1. Error toasts time out after 4 s for everyone (Low, deferred)
- The `Toaster` in `App.jsx` serves both panels. H2 removes the tutor pages' reliance on
  toasts for validation, so the global timing is left for a separate change.

### L2. Page changes wait for a 180 ms exit (Low, kept)
- The page stage leaves for 180 ms before the next page enters. Input is never locked (no
  `pointer-events` or `inert` during the transition) and reduced motion swaps it for a short
  cross-fade. Kept because the brief asks for exact parity with the student panel.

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
- **Remove one accessory.** Done in C2: the icon tiles above Upload's dialog titles.

## What works

- Every text pair in the token set passes AA: ink 15.13, secondary 11.32, muted 5.80 (5.22 on
  the page background), accent 5.97, on-action 7.42 (9.77 hovered), statuses 5.08–5.32 on their
  tints, danger 6.23.
- Press feedback on pointer-down: `scale: 0.965` on every button in the stage, 0.985 on large
  options; reduced motion removes the scale.
- One global focus ring for both panels (`student-nousa.css`) and a forced-colours branch in the
  kit.
- Touch targets grow to 44 px buttons and 40 px chips under `pointer: coarse`.
- The dossier drawer traps focus, closes on Escape, returns focus, and enters and exits along
  the same path, with a fade-only branch for reduced motion.
- Sidebar: two levels, collapsible, no critical actions at the bottom.

## Platform notes

- Phones: header actions go full width below 768 px, inputs are 16 px to stop iOS zoom, and
  dialogs fit within `100dvh − 24px`.
- Light only: the tutor panel pins `color-scheme: light`. A dark tutor theme is deferred and
  the student Appearance setting stays student-only (`dark-mode.md › Best practices`: "Avoid
  offering an app-specific appearance setting").

## Fix log

| ID | Files | Status |
| --- | --- | --- |
| C1 | `UploadQuestion.jsx`, `MakeContestQuestionNextTwo.jsx`, `UploadQuestion.css` | Pending |
| C2, C4 | `UploadQuestion.jsx/.css`, `MakeContestQuestion.jsx/.css`, `MentorLiveClass.jsx`, `tutor-nousa.css` | Pending |
| C3 | `MentorDashboard.css`, `CheatingVerify.css`, `UploadQuestion.css`, `AiQuestionHelper.css` | Pending |
| H1 | `components/common/ConfirmDialog.jsx`, `Dashboard.jsx`, `MakeContestQuestion.jsx`, `StudentDossierDrawer.jsx` | Pending |
| H2 | `UploadQuestion.jsx` | Pending |
| H3 | `UploadQuestion.jsx` | Pending |
| H4 | `tutor-nousa.css` | Pending |
| M1, M2 | `UploadQuestion.jsx`, `MakeContestQuestionNextTwo.jsx` | Pending |
