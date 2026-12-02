import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import english from "../../public/locales/en.json";
import { LanguageContext } from "../context/LanguageContext";
import {
  deleteAttempt,
  getAttempt,
  getStats,
  listMyAttempts,
  updateNotes
} from "../services/practiceApi";
import PracticeHistory from "./PracticeHistory";

vi.mock("../components/layout/Sidebar", () => ({ default: () => null }));
vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn()
  }
}));
vi.mock("../services/practiceApi", () => ({
  listMyAttempts: vi.fn(),
  getStats: vi.fn(),
  getAttempt: vi.fn(),
  deleteAttempt: vi.fn(),
  updateNotes: vi.fn()
}));

const todayKey = new Date().toISOString().slice(0, 10);

const SAMPLE_STATS = {
  overall: {
    totalAttempts: 3,
    totalQuestions: 25,
    attemptedQuestions: 23,
    correctQuestions: 17,
    accuracy: 17 / 23,
    totalObtained: 18.5,
    totalPossible: 25,
    totalTimeSeconds: 1320
  },
  byMode: [
    { _id: "mock_test", count: 2, avgPct: 74 },
    { _id: "qbank_practice", count: 1, avgPct: 80 }
  ],
  bySubject: [
    { _id: "Physics", attempts: 15, correct: 8, attempted: 14, accuracy: 8 / 14 },
    { _id: "Chemistry", attempts: 10, correct: 9, attempted: 9, accuracy: 1 }
  ],
  byChapter: [
    { _id: { subject: "Physics", chapter: "Vector" }, attempts: 8, accuracy: 0.5 },
    { _id: { subject: "Chemistry", chapter: "Organic" }, attempts: 6, accuracy: 0.85 }
  ],
  last14Days: [
    { _id: todayKey, count: 2, avgPct: 76 }
  ],
  filterOptions: {
    subjects: ["Chemistry", "Physics"],
    papers: ["1st Paper", "2nd Paper"],
    chapters: ["Organic", "Vector"],
    topics: ["Dot product"]
  }
};

const SAMPLE_ATTEMPTS = [
  {
    _id: "att-1",
    mode: "mock_test",
    title: "HSC Physics Mock 1",
    subjects: ["Physics"],
    papers: ["1st Paper"],
    chapters: ["Vector"],
    config: { questionCount: 10 },
    marks: { obtained: 7.5, total: 10, percentage: 75, correct: 8, incorrect: 2, skipped: 0 },
    timing: { timeTakenSeconds: 480 },
    createdAt: "2026-12-01T10:00:00.000Z",
    notes: "Review dot product signs"
  },
  {
    _id: "att-2",
    mode: "qbank_practice",
    title: "Organic Warmup",
    subjects: ["Chemistry"],
    papers: ["2nd Paper"],
    chapters: ["Organic"],
    config: { questionCount: 5 },
    marks: { obtained: 2, total: 5, percentage: 40, correct: 2, incorrect: 2, skipped: 1 },
    timing: { timeTakenSeconds: 180 },
    createdAt: "2026-11-30T08:00:00.000Z",
    notes: ""
  }
];

const SAMPLE_DETAIL = {
  ...SAMPLE_ATTEMPTS[0],
  timing: { timeTakenSeconds: 480, averageTimePerQuestion: 48 },
  questions: [
    {
      _id: "q-1",
      subject: "Physics",
      chapter: "Vector",
      isAttempted: true,
      isCorrect: true,
      score: 1,
      maxScore: 1,
      selectedIndex: 0,
      snapshot: {
        type: "mcq",
        questionText: "Unit vector along x-axis?",
        options: [
          { text: "$\\hat{i}$", isCorrect: true },
          { text: "$\\hat{j}$", isCorrect: false }
        ],
        correctIndex: 0,
        solution: "Standard basis vector along the x-axis."
      }
    },
    {
      _id: "q-2",
      subject: "Physics",
      chapter: "Vector",
      isAttempted: true,
      isCorrect: false,
      score: -0.25,
      maxScore: 1,
      selectedIndex: 1,
      snapshot: {
        type: "mcq",
        questionText: "Scalar product of perpendicular vectors?",
        options: [
          { text: "0", isCorrect: true },
          { text: "1", isCorrect: false }
        ],
        correctIndex: 0,
        solution: "$\\vec{A} \\cdot \\vec{B} = AB \\cos 90^\\circ = 0$."
      }
    }
  ]
};

function renderPage(initialSearch = "") {
  window.history.replaceState({}, "", `/practice-history${initialSearch}`);
  const t = (key, params = {}) => (
    english[key]
      ? english[key].replace(/\{(\w+)\}/g, (_, name) => params[name])
      : key
  );

  return render(
    <LanguageContext.Provider value={{ language: "en", t }}>
      <MemoryRouter initialEntries={[`/practice-history${initialSearch}`]}>
        <PracticeHistory />
      </MemoryRouter>
    </LanguageContext.Provider>
  );
}

beforeEach(() => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  getStats.mockResolvedValue(SAMPLE_STATS);
  listMyAttempts.mockResolvedValue({ items: SAMPLE_ATTEMPTS, total: SAMPLE_ATTEMPTS.length });
  getAttempt.mockResolvedValue(SAMPLE_DETAIL);
  updateNotes.mockResolvedValue({ _id: "att-1", notes: "Updated revision note" });
  deleteAttempt.mockResolvedValue({ _id: "att-1" });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

describe("PracticeHistory", () => {
  it("renders top-level KPI summary, momentum insights, revision focus, and attempts", async () => {
    renderPage();

    expect(await screen.findByText("73.9%")).toBeInTheDocument();
    expect(screen.getByText("18.5")).toBeInTheDocument();
    expect(screen.getByText("22m 0s")).toBeInTheDocument();

    const revisionPanel = await screen.findByRole("tabpanel");
    const physicsFocus = within(revisionPanel).getByRole("button", { name: /Physics/i });
    expect(physicsFocus).toHaveTextContent("Building");
    expect(screen.getByRole("button", { name: /Review HSC Physics Mock 1/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Review Organic Warmup/i })).toBeInTheDocument();
  });

  it("switches revision focus between subjects and chapters and drills down into ledger filters", async () => {
    const user = userEvent.setup();
    renderPage();

    const chaptersTab = await screen.findByRole("tab", { name: "Chapters" });
    await user.click(chaptersTab);
    expect(chaptersTab).toHaveAttribute("aria-selected", "true");

    const vectorRow = await screen.findByRole("button", { name: /Vector/i });
    await user.click(vectorRow);

    await waitFor(() => {
      expect(listMyAttempts).toHaveBeenLastCalledWith(
        expect.objectContaining({
          subject: "Physics",
          chapter: "Vector",
          skip: 0
        })
      );
    });
    expect(screen.getByRole("button", { name: "Remove Subject: Physics" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Chapter: Vector" })).toBeInTheDocument();
  });

  it("filters by mode pill, changes sort order, and validates invalid score ranges", async () => {
    const user = userEvent.setup();
    renderPage();

    const modeGroup = await screen.findByRole("group", { name: "Practice mode" });
    const mockModeButton = within(modeGroup).getByRole("button", { name: /Mock test/i });
    await user.click(mockModeButton);

    await waitFor(() => {
      expect(listMyAttempts).toHaveBeenLastCalledWith(
        expect.objectContaining({ mode: "mock_test" })
      );
    });

    await user.selectOptions(screen.getByLabelText("Sort by"), "-marks.percentage -_id");
    await waitFor(() => {
      expect(listMyAttempts).toHaveBeenLastCalledWith(
        expect.objectContaining({ sort: "-marks.percentage -_id" })
      );
    });

    await user.click(screen.getByRole("button", { name: /More filters/i }));
    const minInput = screen.getByLabelText("Minimum");
    fireEvent.change(minInput, { target: { value: "90" } });
    fireEvent.change(screen.getByLabelText("Maximum"), { target: { value: "50" } });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Minimum score must be less than or equal to maximum score."
    );
  });

  it("opens the attempt review drawer, filters questions, saves study notes, and uses inline delete confirmation", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(await screen.findByRole("button", { name: /Review HSC Physics Mock 1/i }));
    const dialog = await screen.findByRole("dialog");

    expect(within(dialog).getByText("Unit vector along x-axis?")).toBeInTheDocument();
    expect(within(dialog).getByText("Scalar product of perpendicular vectors?")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("tab", { name: "Incorrect (1)" }));
    expect(within(dialog).queryByText("Unit vector along x-axis?")).not.toBeInTheDocument();
    expect(within(dialog).getByText("Scalar product of perpendicular vectors?")).toBeInTheDocument();

    const notesBox = within(dialog).getByLabelText("Study notes");
    await user.clear(notesBox);
    await user.type(notesBox, "Updated revision note");
    await user.click(within(dialog).getByRole("button", { name: "Save note" }));

    await waitFor(() => {
      expect(updateNotes).toHaveBeenCalledWith("att-1", "Updated revision note");
    });

    await user.click(within(dialog).getByRole("button", { name: "Delete record" }));
    expect(within(dialog).getByRole("alert")).toHaveTextContent(/Permanently remove/i);
    await user.click(within(dialog).getByRole("button", { name: "Confirm delete" }));

    await waitFor(() => {
      expect(deleteAttempt).toHaveBeenCalledWith("att-1");
    });
  });

  it("supports keyboard navigation across the 14-day momentum bars", async () => {
    renderPage();

    const bars = await screen.findAllByRole("button", { name: /:\s*(No attempts|.*average)/i });
    expect(bars).toHaveLength(14);

    bars[13].focus();
    fireEvent.keyDown(bars[13], { key: "ArrowLeft" });
    expect(bars[12]).toHaveFocus();
    expect(bars[12]).toHaveAttribute("aria-pressed", "true");
  });

  it("loads older attempts when paginated and clears active filters from empty state", async () => {
    const user = userEvent.setup();
    listMyAttempts
      .mockResolvedValueOnce({ items: SAMPLE_ATTEMPTS, total: 105 })
      .mockResolvedValueOnce({
        items: [{
          _id: "att-3",
          mode: "free_practice",
          title: "Written Mechanics Set",
          subjects: ["Physics"],
          config: { questionCount: 2 },
          marks: { obtained: 8, total: 10, percentage: 80, correct: 0, incorrect: 0, skipped: 0, written: 2 },
          timing: { timeTakenSeconds: 300 },
          createdAt: "2026-11-28T08:00:00.000Z"
        }],
        total: 105
      })
      .mockResolvedValueOnce({ items: [], total: 0 })
      .mockResolvedValueOnce({ items: SAMPLE_ATTEMPTS, total: 2 });

    renderPage();

    const loadMoreBtn = await screen.findByRole("button", { name: "Load older attempts" });
    await user.click(loadMoreBtn);

    expect(await screen.findByRole("button", { name: /Review Written Mechanics Set/i })).toBeInTheDocument();
    expect(screen.getByText("2 written")).toBeInTheDocument();

    const modeGroup = screen.getByRole("group", { name: "Practice mode" });
    await user.click(within(modeGroup).getByRole("button", { name: /Free practice/i }));

    expect(await screen.findByText("No matching attempts")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Reset filters" }));

    expect(await screen.findByRole("button", { name: /Review HSC Physics Mock 1/i })).toBeInTheDocument();
  });
});
