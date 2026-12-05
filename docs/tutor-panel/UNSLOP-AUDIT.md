# Unslop audit — tutor panel

Process and sign list from **unslop** by Damir Sokolovsky ([@heydamir](https://x.com/heydamir)),
CC BY 4.0. Screens were judged from Playwright renders (1440×900 and 390×844, mocked API) and
from the source. Line numbers refer to the files before this pass (commit `a1f912c`).

## Verdict

**Heavy slop on all six pages.** Signs run across colour, type, icons, copy and motion, and the six
pages don't share a layout: three header patterns (icon-tile hero card, pill badge over a title,
plain title in a card), three page widths (960, 1180 and full bleed), and two palettes (terracotta
and, on the teacher portal, emerald green). Full nine-pass process. The brand stays: the student
panel already defines it (Nousa warm stone, terracotta, Urbanist), so the passes move the tutor
pages onto it rather than inventing a new one.

## Direction

- **Product.** TopKorbo's teacher workspace, where HSC and admission teachers in Bangladesh
  write questions, run contests and live classes, and review proctoring flags for their students.
- **Character.** Patient, exact, warm.
- **World.** An exam hall and a marking desk: warm paper, graphite, a terracotta marking pencil.
  The paper sets the neutrals (Nousa stone `#f1efe9` / `#fcfbf8`), the pencil is the accent
  (`#7b472f` for actions, `#c97d4b` for marks).
- **Moments.** The content teachers produce and judge: the cohort weak-spot bars on the dashboard,
  the rendered question (KaTeX) in the composer and contest review, the evidence snapshots in
  cheating verify. Colour and detail go there; chrome stays quiet.
- **Signature.** The margin mark: a 3 px terracotta rule on the left edge that says "you are here"
  or "this needs you", echoing the sidebar's rail marker. Used for the current wizard step, the
  open section of a form, and rows that need action. Nowhere else.

## Signs found

### Shared across pages
- Ruled-notebook background lines on every tutor canvas → `Dashboard.css:19-22` (`.dashboard-main`),
  `MakeContestQuestion.css:13` (`.cc-page`), `BecomeTeacher.css:6` (body gradient),
  `UploadQuestion.css` (via `.dashboard-main`), `LiveClassPages.css:20`
- Legacy display font Outfit at weight 800 for headings (`MakeContestQuestion.css` ×13,
  `CheatingVerify.css` ×14, `LiveClassPages.css` ×5, `MentorDashboard.css:244,355`)
- Hard-coded legacy palette (`#C08552`, `#8C5A3C`, `#4B2E2B`, `#FFF8F0`, `rgba(192,133,82,…)`)
  instead of tokens, in every tutor stylesheet and in ~300 inline styles
- Glass cards: `backdrop-filter` on content surfaces (`MakeContestQuestion.css` ×47,
  `MentorDashboard.css` ×18, `LiveClassPages.css` ×10, `CheatingVerify.css` ×5)
- `transition: all` (UploadQuestion ×21, NextTwo ×12, MentorDashboard ×6, MakeContest ×6,
  LiveClass ×6, BecomeTeacher ×6) and hover lifts / scale-ups on cards and buttons
  (UploadQuestion ×10, NextTwo ×9, MakeContest ×5, CheatingVerify ×5)
- Three header patterns and three content widths (see Verdict)

### 1. Tutor dashboard (`/dashboard`)
- Headline "Mentor Command Center" — generic, sounds like any SaaS → `MentorCommandBar.jsx`
- Uppercase tracked labels: "PENDING APPLICATIONS", "COHORT WEAK SPOTS", "STUDENT ROSTER"
  → `MentorDashboard.css:421-423, 505, 535, 913-915, 1122-1124, 1201, 1568, 1735`
- Heavy weights 700/800 ×27 → `MentorDashboard.css:246, 287, 357, 421, …`
- Hue gradients ×8 (primary button, progress, avatars) → `MentorDashboard.css:69, 183, 189, 393, 676, 682, 1220, 1484`
- Colored shadows ×11 → `MentorDashboard.css:146, 325, 340, 407, 521, …`
- Emoji 📬 in roster and dossier, 📝 in submissions empty state
  → `MentorStudentRoster.jsx:248, 324`, `StudentDossierDrawer.jsx:669`, `MentorSubmissionsQueue.jsx:85`
- 🎉 + "Congratulations!" toast after upgrade → `Dashboard.jsx:201, 203`
- Exclamation copy → `StudentDossierDrawer.jsx:601, 619`, `MentorSubmissionsQueue.jsx:85`
- `window.confirm` for contest delete → `Dashboard.jsx:213`; `StudentDossierDrawer.jsx:646`
- Looping animation → `MentorDashboard.css:1221`
- Upcoming-contest rail: trash icon on every card, duplicate clock icons for two different facts,
  card titles truncated at ~20 characters → `Dashboard.jsx` teacher rail, `Dashboard.css:511-640`
- Inline styles in skeleton and cards ×25

### 2. Upload question (`/upload-question`)
- No page header: the page opens on the AI helper card; nothing says where you are
- Narrow centred 960 px column with 180 px bottom padding → `UploadQuestion.css:7-15`
- "AI Question Helper" with a sparkle-styled disclosure and "▼ Expand" text glyph
- Italic placeholders and preview text → `UploadQuestion.css:384, 487, 1221, 1567, 1631`
- Uppercase tracked labels ×10 ("LIVE PREVIEW", option labels) → `UploadQuestion.css:133, 392, 461, …`
- Heavy weights ×16, hue gradients ×4, coloured glows ×7, `transition: all` ×21, hover lifts ×10
- Floating "Math Keyboard" gradient pill with glow → `UploadQuestion.css:1369-1385`
- Exclamation copy in toasts → `UploadQuestion.jsx:752, 885, 1210`
- 56 inline styles → `UploadQuestion.jsx:1484-…`
- Same-weight icon tiles before every section title (decoration, not meaning)

### 3. Live class (`/mentor/live-class`)
- "Mentor Live Studio" hero card with a gradient icon tile and a glowing quota chip
- Sparkle icons on every quick-topic chip → `MentorLiveClass.jsx:21, 438`
- "WEEKLY QUOTA" uppercase tracked → `LiveClassPages.css:121-122, 191-193`
- Hue gradients ×11, glass ×10, coloured shadows ×5, Outfit ×5, weights 700+ ×14
- Gradient "Schedule Live Class" button with glow
- 18 inline styles; cancel dialog title styled inline → `MentorLiveClass.jsx:813`

### 4. Become a teacher (`/teacher`)
- Approved state switches the palette to emerald green (cards, checks, button)
  → `BecomeTeacher.css:579-640`
- 🎉 in the approved headline, "Congratulations!", "Verified Educator Status Active!"
  → `BecomeTeacher.jsx:704-705`
- Invented system jargon: "Script Evaluator Module Enabled", "LaTeX Question Author Suite
  Ready", "Mock Contest Coordinator Dashboard Active" → `BecomeTeacher.jsx:713-721`
- Confetti particles and five other infinite animations → `BecomeTeacher.css:68, 431, 591, 750, 807, 834`
- Hue gradients ×8, coloured glows ×3, weights 700+ ×14, uppercase ×4
- Wordy placeholder "Write a compelling bio … showcasing why we should select you…" → `BecomeTeacher.jsx:508`
- 28 inline styles; `stroke-dasharray` React warning from an inline SVG

### 5. Contest wizard (`/make-contest-question/*`)
- Pill badges over titles: "● Teacher Studio", "● Step 2: Add Questions", "● Step 3: Final Review"
  with a pulsing dot → `MakeContestQuestion.css:45-75`, looping `:62`
- 47 `backdrop-filter` glass surfaces → `MakeContestQuestion.css`
- Gradient "Create New Contest" button with coloured glow → `MakeContestQuestion.css:634-660`
- Uppercase tracked table headers ("CONTEST", "LEVEL & FORMAT", …) → `MakeContestQuestion.css:206-209`
- **5b** `/next`: stale placeholder copy "The question builder for this page will be implemented next"
  and "Contest Details Saved!" → `MakeContestQuestionNext.jsx:64-73`; 7 inline styles
- **5c** `/next-two`: 76 inline styles; "Question saved temporarily!" → `MakeContestQuestionNextTwo.jsx:1036`;
  dashed "Add Question / Click here to…" card
- **5d** `/choose-qbank`: copy says "subjects for the live room" (copied from Battle); step 3 is
  labelled "Settings" but is question selection; sparkle icon → `MakeContestQuestionChooseQBank.jsx:24, 59, 620`;
  uppercase step labels; looping animation `MakeContestQuestionChooseQBank.css:120`
- **5e** `/confirm`: "Contest created successfully!" → `MakeContestQuestionConfirm.jsx:85-86`;
  "1 hours 0 minutes"; raw ids (`physics_1st`) and ISO dates shown to people; button
  "Submit contest details and Questions"; an icon before every field; 55 inline styles

### 6. Cheating verify (`/cheating-verify`)
- Uppercase tracked labels: "EXAM", "REVIEW INDEX", "FLAGGED STUDENTS", "TOTAL DETECTIONS"
  → `CheatingVerify.css:197-199, 573-575, 794-796, 832-833, 1179-1180, 1498-1499`
- Weights 700+ ×31, Outfit ×14, negative tracking on small text `:159, 1615`
- Glowing red "5 Needs Action" pills over the card text; every card carries an "EXAM" tag
- Hue gradients ×5, glass ×5, looping animations `:507, 1324`
- KPI tiles each with a coloured icon tile (decoration)

## Template check

Swap "TopKorbo" for any LMS name and today's screens still fit: "Command Center", "Live Studio",
"Verified Educator Status Active!". After the passes the copy names the teacher's real objects
(students, contests, questions, flagged answers) and the margin mark ties every page to the
sidebar rail.

## What changed, pass by pass

Commits `f321249`, `b728a3c` and the follow-up on this branch. Every page now uses the shared
`tp-` kit in `client/src/styles/tutor-nousa.css`.

1. **Spacing.** One page skeleton everywhere: 28 / 32 / 56 page padding (16 / 16 / 40 on phones),
   a 1280 px column, 24 px between sections, 16 px between cards, card padding 20 / 24 / 24.
   Upload's 960 px form column now sits on the same left edge as every other page instead of
   centring and scrolling inside itself. Rows inside lists share one height.
2. **Colour.** Legacy hex values, terracotta tints and inline colours mapped to the Nousa ramp
   (≈1,200 declarations by a property-aware pass, then hand fixes). The emerald teacher-portal
   palette is gone. No hue gradients, glass or coloured shadows; scrims stay translucent. One
   action colour (`#7b472f`), one mark colour for bars and the margin mark.
3. **Icons.** Heroicons replaced by Lucide (the set the sidebar and student pages use) across
   eight pages. Emoji removed (📬, 📝, 🎉, ✨ in copy, the confetti popper), sparkle icons
   removed, decorative icon tiles before section titles removed, per-subject rainbow icon
   colours removed.
4. **Copy.** Titles name the place: "Your class", "Upload a question", "Live classes", "Become a
   teacher", "Contests", "Proctoring flags". Sentence case throughout, no exclamation marks, no
   "Congratulations!", no invented jargon ("Script Evaluator Module Enabled"), stale placeholder
   copy removed ("will be implemented next", "for the live room"). Copy fixed at the source in
   `public/locales/en.json` / `bn.json`.
5. **Type.** Urbanist for everything (Outfit and Inter stacks removed), weights 400 / 500 / 600,
   no uppercase tracked labels, no italic, tabular figures. Page titles 28–36 px / 600, section
   titles 17 px / 600, body 14 px.
6. **Layout.** One header pattern: eyebrow (wizard step or breadcrumbs), title, one-line
   subtitle, at most one primary and one secondary action on the right. Dashboard gets a
   main column plus a contests rail; the contest list actions moved from a bottom bar into
   the header; cheating verify's header is no longer a card.
7. **Details.** Kit radii (9 / 12 / 16 / 20), quiet status badges with a dot instead of glowing
   pills, plain stat cards (label, figure, what it compares to), a quiet selection fill instead
   of gradient pills, real buttons for every clickable thing that was a `div`.
8. **Visuals.** No generated images: the moments are the product's own content (the weak-chapter
   bars, the rendered question, the proctor's snapshots). The weak-chapter bars were all drawn
   at 100% (their width divided by itself); they now show the accuracy.
9. **Motion.** Removed pulses, confetti, glow loops, bouncy keyboard entrance, `transition: all`,
   hover scale-ups and lifts over 2 px. Kept the student-panel engine untouched for parity
   (page exit/enter, card stagger, liquid pills, icon pop, magnetic primary buttons), and added
   the tutor switchers to it.

## Checklist

- [x] The direction is written and every pass follows it
- [x] Spacing on the 4 px scale; equal things have equal sizes
- [x] Icons, labels and numbers aligned
- [x] One tinted neutral ramp, three text roles, one accent with enough contrast
- [x] No hue gradients, gradient text, glows, coloured shadows or colour blobs
- [x] No emoji left in the tutor interface
- [x] One icon set (Lucide)
- [x] Weights 400–600, no uppercase tracked labels, no italic
- [ ] Right to left — not applicable (English and Bengali, both left to right)
- [x] No exclamation marks, no greeting headline, no unverified claims
- [x] Numbers with tabular figures
- [x] Nested radii add up
- [x] Buttons share the control radius
- [x] No looping or bouncy page motion beyond the student engine kept for parity
- [x] Template check: copy names the teacher's own objects and the margin mark ties pages to the
      sidebar rail

Deliberately kept: the student-panel motion engine includes a `back.out` overshoot on KPI
reveals and the rail marker. The user asked for exact parity with the student panel, so those
stay; the unslop motion rule was applied to everything the pages add on top.
