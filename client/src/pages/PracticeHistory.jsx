/**
 * Practice History
 * A study ledger for reviewing attempts, spotting weak areas,
 * and choosing what to practise next.
 */

import React, {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState
} from "react";
import { Link } from "react-router-dom";
import {
  HiOutlineAcademicCap,
  HiOutlineAdjustments,
  HiOutlineBookOpen,
  HiOutlineCheck,
  HiOutlineCheckCircle,
  HiOutlineChevronDown,
  HiOutlineChevronRight,
  HiOutlineClock,
  HiOutlineCollection,
  HiOutlineFilter,
  HiOutlineLightningBolt,
  HiOutlineMinusCircle,
  HiOutlinePencilAlt,
  HiOutlineSearch,
  HiOutlineSparkles,
  HiOutlineTrash,
  HiOutlineX,
  HiOutlineXCircle
} from "react-icons/hi";
import toast from "react-hot-toast";
import katex from "katex";
import Sidebar from "../components/layout/Sidebar";
import ModalDialog from "../components/common/ModalDialog";
import { useLanguage } from "../hooks/useLanguage";
import {
  deleteAttempt,
  getAttempt,
  getStats,
  listMyAttempts,
  updateNotes
} from "../services/practiceApi";
import { sanitizeHtml } from "../utils/safeHtml";
import "./PracticeHistory.css";
import "katex/dist/katex.min.css";

const MODE_LABELS = {
  mock_test: "Mock test",
  qbank_practice: "QBank practice",
  inline_qbank: "QBank inline",
  free_practice: "Free practice"
};

const SORT_OPTIONS = [
  { value: "-createdAt -_id", labelKey: "practice.sort.newest" },
  { value: "createdAt _id", labelKey: "practice.sort.oldest" },
  { value: "-marks.percentage -_id", labelKey: "practice.sort.highest" },
  { value: "marks.percentage _id", labelKey: "practice.sort.lowest" },
  { value: "-timing.timeTakenSeconds -_id", labelKey: "practice.sort.longest" }
];

const DEFAULT_SORT = SORT_OPTIONS[0].value;
const VALID_SORT_VALUES = new Set(SORT_OPTIONS.map((option) => option.value));

const EMPTY_FILTERS = Object.freeze({
  mode: "",
  subject: "",
  paper: "",
  chapter: "",
  topic: "",
  minPercentage: "",
  maxPercentage: "",
  from: "",
  to: ""
});

const EMPTY_OVERALL = Object.freeze({
  totalAttempts: 0,
  totalQuestions: 0,
  attemptedQuestions: 0,
  correctQuestions: 0,
  accuracy: 0,
  totalObtained: 0,
  totalPossible: 0,
  totalTimeSeconds: 0
});

const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  day: "2-digit",
  month: "short",
  year: "numeric"
});

const TIME_FORMATTER = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit"
});

const TREND_DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC"
});

const SHORT_DAY_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  timeZone: "UTC"
});

const NUMBER_FORMATTER = new Intl.NumberFormat();
const PERCENT_FORMATTERS = {
  0: new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }),
  1: new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
  })
};

const FILTER_KEYS = Object.keys(EMPTY_FILTERS);
const ADVANCED_FILTER_KEYS = FILTER_KEYS.filter((key) => key !== "mode");
const ATTEMPTS_PAGE_SIZE = 100;
const OPTION_LETTERS = ["A", "B", "C", "D", "E", "F"];
const MAX_NOTE_LENGTH = 1000;

function getInitialFilters() {
  if (typeof window === "undefined") return { ...EMPTY_FILTERS };
  const searchParams = new URLSearchParams(window.location.search);
  const initialFilters = { ...EMPTY_FILTERS };
  FILTER_KEYS.forEach((key) => {
    initialFilters[key] = searchParams.get(key) || "";
  });
  return initialFilters;
}

function getInitialSort() {
  if (typeof window === "undefined") return DEFAULT_SORT;
  const candidate = new URLSearchParams(window.location.search).get("sort") || "";
  return VALID_SORT_VALUES.has(candidate) ? candidate : DEFAULT_SORT;
}

function validateFilters(filters) {
  const { minPercentage, maxPercentage, from, to } = filters;
  const scores = [minPercentage, maxPercentage].filter(Boolean).map(Number);
  if (scores.some((value) => !Number.isFinite(value) || value < 0 || value > 100)) {
    return { range: "score", message: "Enter scores between 0 and 100." };
  }
  if (minPercentage && maxPercentage && Number(minPercentage) > Number(maxPercentage)) {
    return { range: "score", message: "Minimum score must be less than or equal to maximum score." };
  }
  if ([from, to].some((date) => date && (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))))) {
    return { range: "date", message: "Enter valid dates." };
  }
  if (from && to && from > to) {
    return { range: "date", message: "The start date must be before or equal to the end date." };
  }
  return null;
}

function formatNumber(value) {
  return NUMBER_FORMATTER.format(Number(value) || 0);
}

function formatDate(iso) {
  if (!iso) return { date: "No date", time: "" };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: "No date", time: "" };
  return {
    date: DATE_FORMATTER.format(date),
    time: TIME_FORMATTER.format(date)
  };
}

function formatDuration(seconds = 0) {
  const safeSeconds = Math.max(0, Math.round(Number(seconds) || 0));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainingSeconds = safeSeconds % 60;

  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m ${remainingSeconds}s`;
}

function formatPercentage(value, decimals = 0) {
  const percentage = Number(value) || 0;
  const formatter = PERCENT_FORMATTERS[decimals] || PERCENT_FORMATTERS[0];
  return `${formatter.format(percentage)}%`;
}

function percentageFromRatio(value) {
  return Math.max(0, Math.min(100, (Number(value) || 0) * 100));
}

function getScoreBand(percentage) {
  const value = Number(percentage) || 0;
  if (value >= 75) return { tone: "good", label: "Strong" };
  if (value >= 50) return { tone: "warn", label: "Steady" };
  return { tone: "bad", label: "Revise" };
}

function getRevisionBand(accuracy) {
  const value = Number(accuracy) || 0;
  if (value >= 75) return { tone: "good", label: "Strong" };
  if (value >= 55) return { tone: "warn", label: "Building" };
  return { tone: "bad", label: "Needs focus" };
}

function getSafeImageUrl(url) {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.startsWith("/") ||
    /^data:image\/(png|jpeg|webp|gif);base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}

function buildMomentumDays(rawDays = [], today = new Date()) {
  const byDate = new Map(rawDays.map((day) => [day._id, day]));
  const days = [];

  for (let offset = 13; offset >= 0; offset -= 1) {
    const date = new Date(today);
    // The summary API groups attempts by UTC calendar day.
    date.setUTCDate(today.getUTCDate() - offset);
    const key = date.toISOString().slice(0, 10);
    const source = byDate.get(key);
    const average = Math.max(0, Math.min(100, Number(source?.avgPct) || 0));

    days.push({
      key,
      average,
      count: Number(source?.count) || 0,
      label: SHORT_DAY_FORMATTER.format(date),
      dateLabel: TREND_DATE_FORMATTER.format(date)
    });
  }

  return days;
}

function getQuestionStatus(question) {
  if (!question?.isAttempted) return "skipped";
  if (question?.snapshot?.type && question.snapshot.type !== "mcq" && question.isCorrect === null) {
    return "written";
  }
  return question.isCorrect ? "correct" : "incorrect";
}

function renderMarkdownWithMath(text) {
  if (!text) return { __html: "" };

  const normalizedText = text.replace(/\\\\([a-zA-Z\d_{}%])/g, "\\$1");
  const mathBlocks = [];

  let processed = normalizedText.replace(/\$\$([\s\S]+?)\$\$/g, (match, value) => {
    try {
      const rendered = katex.renderToString(value.trim(), {
        displayMode: true,
        throwOnError: false
      });
      const index = mathBlocks.length;
      mathBlocks.push(rendered);
      return `%%MATH_BLOCK_${index}%%`;
    } catch {
      return match;
    }
  });

  processed = processed.replace(/\$([^$]+)\$/g, (match, value) => {
    try {
      const rendered = katex.renderToString(value.trim(), {
        displayMode: false,
        throwOnError: false
      });
      const index = mathBlocks.length;
      mathBlocks.push(rendered);
      return `%%MATH_BLOCK_${index}%%`;
    } catch {
      return match;
    }
  });

  processed = processed
    .replace(
      /^### (.+)$/gm,
      '<div class="ph-rich-heading ph-rich-heading--small">$1</div>'
    )
    .replace(
      /^## (.+)$/gm,
      '<div class="ph-rich-heading ph-rich-heading--medium">$1</div>'
    )
    .replace(
      /^# (.+)$/gm,
      '<div class="ph-rich-heading ph-rich-heading--large">$1</div>'
    )
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(
      /^(\d+)\.\s/gm,
      '<span class="ph-rich-step">$1</span>'
    )
    .replace(
      /^[-•]\s(.+)$/gm,
      '<div class="ph-rich-bullet"><span aria-hidden="true">•</span><span>$1</span></div>'
    )
    .replace(/\n\n/g, '<div class="ph-rich-break"></div>')
    .replace(/\n/g, "<br/>");

  mathBlocks.forEach((renderedMath, index) => {
    processed = processed.replace(
      `%%MATH_BLOCK_${index}%%`,
      () => renderedMath
    );
  });

  return { __html: sanitizeHtml(processed) };
}

function handleLinearArrowKeys(event, container, itemSelector, onActivate) {
  const items = Array.from(container?.querySelectorAll(itemSelector) || []);
  if (!items.length) return;
  const currentIndex = items.indexOf(event.currentTarget);
  if (currentIndex === -1) return;

  const rtl = typeof getComputedStyle === "function" && getComputedStyle(container).direction === "rtl";
  const nextDelta = rtl ? -1 : 1;
  let targetIndex = null;

  if (event.key === "ArrowRight") targetIndex = (currentIndex + nextDelta + items.length) % items.length;
  else if (event.key === "ArrowLeft") targetIndex = (currentIndex - nextDelta + items.length) % items.length;
  else if (event.key === "Home") targetIndex = 0;
  else if (event.key === "End") targetIndex = items.length - 1;

  if (targetIndex === null) return;
  event.preventDefault();
  const nextButton = items[targetIndex];
  nextButton.focus();
  onActivate?.(targetIndex, nextButton);
}

export default function PracticeHistory() {
  const { t } = useLanguage();
  const [user] = useState(() => ({
    name: localStorage.getItem("topkorbo_name") || "Student",
    role: localStorage.getItem("topkorbo_role") || "student"
  }));
  const [loading, setLoading] = useState(true);
  const [attempts, setAttempts] = useState([]);
  const [total, setTotal] = useState(0);
  const [listError, setListError] = useState("");
  const [statsError, setStatsError] = useState("");
  const [listRevision, setListRevision] = useState(0);
  const [offset, setOffset] = useState(0);
  const [nextOffset, setNextOffset] = useState(0);
  const [statsRevision, setStatsRevision] = useState(0);
  const [stats, setStats] = useState(null);
  const [filters, setFilters] = useState(getInitialFilters);
  const [sort, setSort] = useState(getInitialSort);
  const [filtersOpen, setFiltersOpen] = useState(() => (
    ADVANCED_FILTER_KEYS.some((key) => Boolean(getInitialFilters()[key]))
  ));
  const [drawer, setDrawer] = useState({ status: "closed", attempt: null });
  const drawerRequestRef = useRef(0);
  const filterError = useMemo(() => validateFilters(filters), [filters]);
  const effectiveFiltersOpen = filtersOpen || Boolean(filterError);

  const refreshAttempts = () => {
    setListError("");
    setLoading(true);
    setListRevision((revision) => revision + 1);
  };

  const loadOlderAttempts = () => {
    if (loading || filterError || nextOffset === 0 || nextOffset >= total) return;
    if (listError) {
      refreshAttempts();
      return;
    }
    setLoading(true);
    setOffset(nextOffset);
  };

  const refreshStats = () => {
    setStatsError("");
    setStatsRevision((revision) => revision + 1);
  };

  useEffect(() => {
    if (filterError) return undefined;
    let active = true;

    const loadAttempts = async () => {
      const params = {};
      Object.entries(filters).forEach(([key, value]) => {
        if (value !== "" && value !== null && value !== undefined) {
          params[key] = value;
        }
      });

      try {
        const response = await listMyAttempts({
          ...params,
          limit: ATTEMPTS_PAGE_SIZE,
          skip: offset,
          sort
        });
        if (!active) return;
        const items = response.items || [];
        const totalRecords = response.total || 0;
        if (items.length === 0 && offset < totalRecords) {
          setListError("Practice attempts could not be refreshed.");
          return;
        }
        setAttempts((previous) => {
          if (offset === 0) return items;
          const existing = new Set(previous.map((attempt) => attempt._id));
          return [...previous, ...items.filter((attempt) => !existing.has(attempt._id))];
        });
        setTotal(totalRecords);
        setNextOffset(items.length ? offset + items.length : 0);
      } catch {
        if (active) setListError("Practice attempts could not be refreshed.");
      } finally {
        if (active) setLoading(false);
      }
    };

    loadAttempts();
    return () => {
      active = false;
    };
  }, [filters, filterError, listRevision, offset, sort]);

  useEffect(() => {
    let active = true;

    const loadStats = async () => {
      try {
        const response = await getStats();
        if (active) setStats(response);
      } catch {
        if (active) setStatsError("Practice statistics could not be refreshed.");
      }
    };

    loadStats();
    return () => {
      active = false;
    };
  }, [statsRevision]);

  useEffect(() => {
    const url = new URL(window.location.href);
    FILTER_KEYS.forEach((key) => {
      if (filters[key]) url.searchParams.set(key, filters[key]);
      else url.searchParams.delete(key);
    });
    if (sort && sort !== DEFAULT_SORT) url.searchParams.set("sort", sort);
    else url.searchParams.delete("sort");
    window.history.replaceState(window.history.state, "", url);
  }, [filters, sort]);

  const filterOptions = useMemo(() => Object.fromEntries(
    [["subjects", "subject"], ["papers", "paper"], ["chapters", "chapter"], ["topics", "topic"]]
      .map(([plural, singular]) => [plural, [...new Set([
        ...(stats?.filterOptions?.[plural] || []),
        ...attempts.flatMap((attempt) => attempt[plural] || []),
        filters[singular]
      ].filter(Boolean))].sort()])
  ), [attempts, filters, stats]);

  const activeFilterCount = FILTER_KEYS.filter((key) => Boolean(filters[key])).length;
  const advancedFilterCount = ADVANCED_FILTER_KEYS.filter((key) => Boolean(filters[key])).length;

  const applyFilterPatch = (patch) => {
    setFilters((current) => {
      const next = { ...current, ...patch };
      const hasChanged = FILTER_KEYS.some((key) => next[key] !== current[key]);
      if (!hasChanged) return current;
      const nextError = validateFilters(next);
      setListError("");
      setOffset(0);
      setNextOffset(0);
      setLoading(!nextError);
      return next;
    });
  };

  const handleFilterChange = (name, value) => {
    applyFilterPatch({ [name]: value });
  };

  const handleSortChange = (nextSort) => {
    if (!VALID_SORT_VALUES.has(nextSort) || nextSort === sort) return;
    setListError("");
    setOffset(0);
    setNextOffset(0);
    setLoading(true);
    setSort(nextSort);
  };

  const handleDrillDown = (subject, chapter = "") => {
    const sameSubject = filters.subject === subject;
    const sameChapter = filters.chapter === chapter;
    if (sameSubject && sameChapter) {
      applyFilterPatch({ subject: "", chapter: "" });
      return;
    }
    applyFilterPatch({ subject: subject || "", chapter: chapter || "" });
  };

  const clearFilters = () => {
    if (activeFilterCount === 0) return;
    setListError("");
    setOffset(0);
    setNextOffset(0);
    setLoading(true);
    setFilters({ ...EMPTY_FILTERS });
  };

  const closeDrawer = useCallback(() => {
    drawerRequestRef.current += 1;
    setDrawer({ status: "closed", attempt: null });
  }, []);

  const openDetail = async (id) => {
    const requestId = drawerRequestRef.current + 1;
    drawerRequestRef.current = requestId;
    setDrawer({ status: "loading", attempt: null });

    try {
      const attempt = await getAttempt(id);
      if (drawerRequestRef.current === requestId) {
        setDrawer({ status: "ready", attempt });
      }
    } catch (error) {
      if (drawerRequestRef.current === requestId) {
        setDrawer({ status: "closed", attempt: null });
        toast.error(error?.message || "Failed to load attempt");
      }
    }
  };

  const handleSaveNotes = async (id, notes) => {
    try {
      const result = await updateNotes(id, notes);
      const savedNotes = typeof result?.notes === "string" ? result.notes : notes;
      setDrawer((current) => (
        current.attempt?._id === id
          ? { ...current, attempt: { ...current.attempt, notes: savedNotes } }
          : current
      ));
      setAttempts((records) => records.map((item) => (
        item._id === id ? { ...item, notes: savedNotes } : item
      )));
      toast.success("Note saved");
      return true;
    } catch {
      toast.error("Could not save note");
      return false;
    }
  };

  const handleDelete = async (id) => {
    try {
      await deleteAttempt(id);
    } catch {
      toast.error("Delete failed");
      return false;
    }

    closeDrawer();
    toast.success("Attempt deleted");
    setAttempts((records) => records.filter((attempt) => attempt._id !== id));
    setTotal((count) => Math.max(0, count - 1));
    setOffset(0);
    setNextOffset(0);
    refreshAttempts();
    refreshStats();
    return true;
  };

  const drawerDate = drawer.attempt?.createdAt ? formatDate(drawer.attempt.createdAt) : null;

  return (
    <React.Fragment>
      <div className="dashboard-container practice-history-page">
        <a className="ph-skip-link" href="#practice-history-content">
          {t("practice.skip")}
        </a>
        <Sidebar user={user} activeTab="practice-history" />

        <main id="practice-history-content" className="practice-history-main" tabIndex={-1}>
          <header className="ph-page-heading">
            <div className="ph-page-heading__copy">
              <h1>{t("practice.title")}</h1>
              <p>{t("practice.description")}</p>
            </div>
            <div className="ph-heading-actions">
              <Link to="/mock-test" className="ph-action-link">
                <HiOutlineClock aria-hidden="true" />
                {t("practice.cta.mock_test")}
              </Link>
              <Link to="/qbank" className="ph-action-link ph-action-link--primary">
                <HiOutlineBookOpen aria-hidden="true" />
                {t("practice.cta.qbank")}
              </Link>
            </div>
          </header>

          <section className="ph-statistics" aria-labelledby="ph-statistics-title">
            <div className="ph-statistics__header">
              <h2 id="ph-statistics-title" tabIndex={-1}>{t("practice.statistics")}</h2>
              <a className="ph-jump-link" href="#ph-ledger-title">{t("practice.attempts")}</a>
            </div>

            {statsError ? (
              <div className="ph-inline-error ph-inline-error--banner" lang="en">
                <p role="alert">{statsError}</p>
                <button type="button" className="ph-reset-button" onClick={refreshStats}>
                  {t("common.retry")}
                </button>
              </div>
            ) : null}

            {stats ? (
              <PracticeOverview
                stats={stats}
                activeMode={filters.mode}
                activeSubject={filters.subject}
                activeChapter={filters.chapter}
                onSelectMode={(mode) => handleFilterChange("mode", filters.mode === mode ? "" : mode)}
                onDrillDown={handleDrillDown}
              />
            ) : !statsError ? (
              <OverviewSkeleton />
            ) : null}
          </section>

          <section className="ph-ledger" aria-labelledby="ph-ledger-title">
            <LedgerControls
              total={total}
              loadedCount={attempts.length}
              loading={loading && !filterError}
              error={listError}
              invalidFilters={Boolean(filterError)}
              isOlderPage={offset > 0}
              filters={filters}
              options={filterOptions}
              sort={sort}
              filtersOpen={effectiveFiltersOpen}
              activeFilterCount={activeFilterCount}
              advancedFilterCount={advancedFilterCount}
              filterError={filterError}
              byMode={stats?.byMode || []}
              onToggleFilters={() => setFiltersOpen((open) => !open)}
              onFilterChange={handleFilterChange}
              onSortChange={handleSortChange}
              onClear={clearFilters}
            />

            <AttemptFeed
              attempts={attempts}
              loading={loading && !filterError}
              error={listError}
              invalidFilters={Boolean(filterError)}
              onRetry={!filterError && listError ? refreshAttempts : undefined}
              activeFilterCount={activeFilterCount}
              onResetFilters={clearFilters}
              onOpen={openDetail}
              isOlderPage={offset > 0}
              hasMore={nextOffset > 0 && nextOffset < total}
              onLoadOlder={loadOlderAttempts}
            />
          </section>
        </main>

        {drawer.status !== "closed" ? (
          <DrawerShell
            title={
              drawer.status === "ready"
                ? drawer.attempt?.title || "Attempt review"
                : "Opening attempt"
            }
            kicker={
              drawer.status === "ready"
                ? `${MODE_LABELS[drawer.attempt?.mode] || drawer.attempt?.mode || "Practice"}${drawerDate?.date ? ` · ${drawerDate.date}` : ""}`
                : "Attempt review"
            }
            onClose={closeDrawer}
          >
            {drawer.status === "loading" ? (
              <DrawerLoading />
            ) : (
              <AttemptDetail
                key={drawer.attempt?._id || "attempt"}
                attempt={drawer.attempt}
                onSaveNotes={handleSaveNotes}
                onDelete={handleDelete}
              />
            )}
          </DrawerShell>
        ) : null}
      </div>
    </React.Fragment>
  );
}

function OverviewSkeleton() {
  return (
    <div className="ph-overview-skeleton" role="status" aria-label="Loading practice statistics">
      <div className="ph-kpi-grid" aria-hidden="true">
        {[1, 2, 3, 4].map((slot) => (
          <div className={`ph-kpi-card ph-kpi-card--tone-${slot} ph-kpi-card--skeleton`} key={slot}>
            <span className="ph-skeleton-line ph-skeleton-line--short" />
            <span className="ph-skeleton-line ph-skeleton-line--lg" />
            <span className="ph-skeleton-line" />
          </div>
        ))}
      </div>
      <div className="ph-insights-grid" aria-hidden="true">
        <div className="ph-momentum ph-skeleton-panel" />
        <div className="ph-signal-card ph-skeleton-panel" />
      </div>
    </div>
  );
}

function PracticeOverview({
  stats,
  activeMode,
  activeSubject,
  activeChapter,
  onSelectMode,
  onDrillDown
}) {
  const { t } = useLanguage();
  const overall = stats?.overall || EMPTY_OVERALL;
  const accuracy = percentageFromRatio(overall.accuracy);
  const netPercentage = overall.totalPossible > 0
    ? (overall.totalObtained / overall.totalPossible) * 100
    : 0;
  const momentumDays = useMemo(
    () => buildMomentumDays(stats?.last14Days || []),
    [stats?.last14Days]
  );

  const byMode = stats?.byMode || [];
  const topMode = [...byMode].sort((a, b) => (b.count || 0) - (a.count || 0))[0];

  return (
    <div className="ph-statistics__metrics">
      <div className="ph-kpi-grid">
        <article className="ph-kpi-card ph-kpi-card--tone-1">
          <div className="ph-kpi-card__top">
            <span className="ph-kpi-card__label">{t("practice.kpi.accuracy")}</span>
            <HiOutlineCheckCircle className="ph-kpi-card__icon" aria-hidden="true" />
          </div>
          <strong className="ph-kpi-card__value">{formatPercentage(accuracy, 1)}</strong>
          <p className="ph-kpi-card__meta" lang="en">
            {formatNumber(overall.correctQuestions)} correct of {formatNumber(overall.attemptedQuestions)} answered
          </p>
        </article>

        <article className="ph-kpi-card ph-kpi-card--tone-2">
          <div className="ph-kpi-card__top">
            <span className="ph-kpi-card__label">{t("practice.kpi.attempts")}</span>
            <HiOutlineCollection className="ph-kpi-card__icon" aria-hidden="true" />
          </div>
          <strong className="ph-kpi-card__value">{formatNumber(overall.totalAttempts)}</strong>
          <p className="ph-kpi-card__meta" lang="en">
            {topMode
              ? `Most frequent: ${MODE_LABELS[topMode._id] || topMode._id} (${formatNumber(topMode.count)})`
              : "No sessions recorded yet"}
          </p>
        </article>

        <article className="ph-kpi-card ph-kpi-card--tone-3">
          <div className="ph-kpi-card__top">
            <span className="ph-kpi-card__label">{t("practice.kpi.marks")}</span>
            <HiOutlineAcademicCap className="ph-kpi-card__icon" aria-hidden="true" />
          </div>
          <strong className="ph-kpi-card__value">
            {formatNumber(overall.totalObtained)}
            <small>/{formatNumber(overall.totalPossible)}</small>
          </strong>
          <p className="ph-kpi-card__meta" lang="en">
            {overall.totalPossible > 0
              ? `${formatPercentage(netPercentage, 1)} aggregate mark ratio`
              : "Marks appear after graded attempts"}
          </p>
        </article>

        <article className="ph-kpi-card ph-kpi-card--tone-4">
          <div className="ph-kpi-card__top">
            <span className="ph-kpi-card__label">{t("practice.kpi.time")}</span>
            <HiOutlineClock className="ph-kpi-card__icon" aria-hidden="true" />
          </div>
          <strong className="ph-kpi-card__value">{formatDuration(overall.totalTimeSeconds)}</strong>
          <p className="ph-kpi-card__meta" lang="en">
            {formatNumber(overall.totalQuestions)} question{overall.totalQuestions === 1 ? "" : "s"} seen
          </p>
        </article>
      </div>

      <div className="ph-insights-grid">
        <MomentumRail
          days={momentumDays}
          overallAccuracy={accuracy}
          hasAttempts={overall.totalAttempts > 0}
          byMode={byMode}
          activeMode={activeMode}
          onSelectMode={onSelectMode}
        />
        <RevisionFocus
          subjects={stats?.bySubject || []}
          chapters={stats?.byChapter || []}
          activeSubject={activeSubject}
          activeChapter={activeChapter}
          onDrillDown={onDrillDown}
        />
      </div>
    </div>
  );
}

function MomentumRail({
  days,
  overallAccuracy,
  hasAttempts,
  byMode,
  activeMode,
  onSelectMode
}) {
  const { t } = useLanguage();
  const chartId = useId();
  const groupRef = useRef(null);
  const [selectedDate, setSelectedDate] = useState("");
  const selectedDay = days.find((day) => day.key === selectedDate)
    || days.findLast((day) => day.count > 0)
    || days.at(-1);
  const activeDaysCount = days.filter((day) => day.count > 0).length;

  return (
    <section className="ph-momentum" aria-labelledby={`${chartId}-title`}>
      <div className="ph-momentum__header">
        <div>
          <h3 id={`${chartId}-title`}>{t("practice.insights.momentum")}</h3>
          <p className="ph-momentum__sub" lang="en">
            {activeDaysCount} active day{activeDaysCount === 1 ? "" : "s"} in the last 2 weeks (UTC)
          </p>
        </div>
        <output className="ph-momentum__readout" aria-live="polite" lang="en">
          <strong>{selectedDay.dateLabel}</strong>
          <span>
            {selectedDay.count
              ? `${formatPercentage(selectedDay.average, 1)} · ${formatNumber(selectedDay.count)} ${selectedDay.count === 1 ? "attempt" : "attempts"}`
              : "No attempts"}
          </span>
        </output>
      </div>

      <div className="ph-momentum__plot">
        <div className="ph-momentum__scale" aria-hidden="true">
          <span>100%</span>
          <span>50%</span>
          <span>0%</span>
        </div>

        <div
          ref={groupRef}
          className="ph-momentum__chart"
          role="group"
          aria-label="Daily average scores over the past 14 days"
        >
          {hasAttempts ? (
            <span
              className="ph-momentum__avg-line"
              style={{ "--ph-avg-height": `${overallAccuracy}%` }}
              aria-hidden="true"
            />
          ) : null}

          {days.map((day, index) => {
            const isSelected = day.key === selectedDay.key;
            const summaryText = day.count
              ? `${day.dateLabel}: ${formatPercentage(day.average, 1)} average across ${formatNumber(day.count)} ${day.count === 1 ? "attempt" : "attempts"}`
              : `${day.dateLabel}: No attempts`;

            return (
              <button
                key={day.key}
                type="button"
                className="ph-momentum__day"
                aria-label={summaryText}
                aria-pressed={isSelected}
                data-selected={isSelected}
                data-empty={!day.count}
                title={summaryText}
                onClick={() => setSelectedDate(day.key)}
                onKeyDown={(event) => handleLinearArrowKeys(
                  event,
                  groupRef.current,
                  ".ph-momentum__day",
                  (nextIndex) => setSelectedDate(days[nextIndex].key)
                )}
                data-index={index}
              >
                <span
                  className="ph-momentum__bar"
                  style={{ "--ph-bar-height": `${day.average}%` }}
                />
              </button>
            );
          })}
        </div>

        <div className="ph-momentum__dates" aria-hidden="true">
          <span>{days[0].label}</span>
          <span>{days[Math.floor(days.length / 2)].label}</span>
          <span>{days.at(-1).label}</span>
        </div>
      </div>

      {byMode.length > 0 ? (
        <div className="ph-mode-breakdown" lang="en" aria-label="Mode summary">
          {byMode.map((entry) => {
            const isPressed = activeMode === entry._id;
            return (
              <button
                key={entry._id}
                type="button"
                className="ph-mode-stat"
                aria-pressed={isPressed}
                onClick={() => onSelectMode(entry._id)}
              >
                <span className="ph-mode-stat__name">{MODE_LABELS[entry._id] || entry._id}</span>
                <span className="ph-mode-stat__value">
                  {formatNumber(entry.count)} · {formatPercentage(entry.avgPct || 0)}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}

function RevisionFocus({ subjects, chapters, activeSubject, activeChapter, onDrillDown }) {
  const { t } = useLanguage();
  const [scope, setScope] = useState("subjects");
  const tablistRef = useRef(null);
  const titleId = useId();
  const subjectsTabId = useId();
  const chaptersTabId = useId();
  const panelId = useId();

  const focusSubjects = useMemo(
    () => [...subjects].sort((a, b) => (a.accuracy || 0) - (b.accuracy || 0)).slice(0, 5),
    [subjects]
  );

  const focusChapters = useMemo(
    () => [...chapters].sort((a, b) => (a.accuracy || 0) - (b.accuracy || 0)).slice(0, 5),
    [chapters]
  );

  const items = scope === "subjects" ? focusSubjects : focusChapters;

  const activateTab = (nextScope) => {
    setScope(nextScope);
  };

  return (
    <section className="ph-signal-card" aria-labelledby={titleId}>
      <div className="ph-signal-card__heading">
        <div>
          <h3 id={titleId}>{t("practice.insights.focus")}</h3>
          <p className="ph-signal-card__sub" lang="en">Lowest accuracy areas — select to filter ledger</p>
        </div>

        <div
          ref={tablistRef}
          className="ph-signal-tabs"
          role="tablist"
          aria-label="Revision scope"
        >
          <button
            id={subjectsTabId}
            type="button"
            role="tab"
            aria-selected={scope === "subjects"}
            aria-controls={panelId}
            tabIndex={scope === "subjects" ? 0 : -1}
            className="ph-signal-tab"
            onClick={() => activateTab("subjects")}
            onKeyDown={(event) => handleLinearArrowKeys(
              event,
              tablistRef.current,
              '[role="tab"]',
              (idx) => activateTab(idx === 0 ? "subjects" : "chapters")
            )}
          >
            {t("practice.insights.subjects")}
          </button>
          <button
            id={chaptersTabId}
            type="button"
            role="tab"
            aria-selected={scope === "chapters"}
            aria-controls={panelId}
            tabIndex={scope === "chapters" ? 0 : -1}
            className="ph-signal-tab"
            onClick={() => activateTab("chapters")}
            onKeyDown={(event) => handleLinearArrowKeys(
              event,
              tablistRef.current,
              '[role="tab"]',
              (idx) => activateTab(idx === 0 ? "subjects" : "chapters")
            )}
          >
            {t("practice.insights.chapters")}
          </button>
        </div>
      </div>

      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={scope === "subjects" ? subjectsTabId : chaptersTabId}
      >
        {items.length > 0 ? (
          <div className="ph-signal-list" lang="en">
            {items.map((item) => {
              const isChapter = scope === "chapters";
              const subjectName = isChapter
                ? (item._id?.subject || "")
                : (item._id || "Uncategorised");
              const chapterName = isChapter ? (item._id?.chapter || "Untitled chapter") : "";
              const primaryLabel = isChapter ? chapterName : subjectName;
              const accuracy = percentageFromRatio(item.accuracy);
              const band = getRevisionBand(accuracy);
              const isFiltered = isChapter
                ? activeSubject === subjectName && activeChapter === chapterName
                : activeSubject === subjectName && !activeChapter;

              return (
                <button
                  type="button"
                  key={isChapter ? `${subjectName}::${chapterName}` : subjectName}
                  className="ph-signal"
                  aria-pressed={isFiltered}
                  onClick={() => onDrillDown(
                    isChapter ? subjectName : (item._id || ""),
                    isChapter ? chapterName : ""
                  )}
                >
                  <div className="ph-signal__row">
                    <span className="ph-signal__title">
                      <span>{primaryLabel}</span>
                      {isChapter && subjectName ? <small>{subjectName}</small> : null}
                    </span>
                    <span className="ph-signal__meta">
                      <span className={`ph-band-pill ph-band-pill--${band.tone}`}>
                        {band.label}
                      </span>
                      <strong>{formatPercentage(accuracy)}</strong>
                    </span>
                  </div>
                  <div className="ph-signal__meter-row">
                    <span className="ph-signal__track" aria-hidden="true">
                      <span
                        className={`ph-signal__fill ph-signal__fill--${band.tone}`}
                        style={{ inlineSize: `${accuracy}%` }}
                      />
                    </span>
                    <span className="ph-signal__attempts">
                      {formatNumber(item.attempts)} {item.attempts === 1 ? "Q" : "Qs"}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <p className="ph-signal-card__empty" lang="en">
            {scope === "subjects"
              ? "Subject signals appear after your first completed practice."
              : "Chapter signals appear once attempts include chapter tags."}
          </p>
        )}
      </div>
    </section>
  );
}

function LedgerControls({
  total,
  loadedCount,
  loading,
  error,
  invalidFilters,
  isOlderPage,
  filters,
  options,
  sort,
  filtersOpen,
  activeFilterCount,
  advancedFilterCount,
  filterError,
  byMode,
  onToggleFilters,
  onFilterChange,
  onSortChange,
  onClear
}) {
  const { t } = useLanguage();
  const sortSelectId = useId();
  const trayId = useId();

  const modeCounts = useMemo(
    () => Object.fromEntries((byMode || []).map((entry) => [entry._id, entry.count || 0])),
    [byMode]
  );

  const modeButtons = [
    { value: "", label: t("practice.filter.all_modes"), count: null },
    ...Object.keys(MODE_LABELS).map((value) => ({
      value,
      label: t(`practice.mode.${value}`),
      count: modeCounts[value] ?? null
    }))
  ];

  const activeChips = useMemo(() => {
    const chips = [];
    if (filters.mode) {
      chips.push({ key: "mode", label: `${t("practice.filter.mode")}: ${t(`practice.mode.${filters.mode}`)}` });
    }
    if (filters.subject) chips.push({ key: "subject", label: `${t("rb.filter.subject")}: ${filters.subject}` });
    if (filters.paper) chips.push({ key: "paper", label: `${t("rb.filter.paper")}: ${filters.paper}` });
    if (filters.chapter) chips.push({ key: "chapter", label: `${t("practice.filter.chapter")}: ${filters.chapter}` });
    if (filters.topic) chips.push({ key: "topic", label: `${t("practice.filter.topic")}: ${filters.topic}` });
    if (filters.minPercentage) chips.push({ key: "minPercentage", label: `${t("practice.filter.minimum")}: ${filters.minPercentage}%` });
    if (filters.maxPercentage) chips.push({ key: "maxPercentage", label: `${t("practice.filter.maximum")}: ${filters.maxPercentage}%` });
    if (filters.from) chips.push({ key: "from", label: `${t("practice.filter.from")}: ${filters.from}` });
    if (filters.to) chips.push({ key: "to", label: `${t("practice.filter.to")}: ${filters.to}` });
    return chips;
  }, [filters, t]);

  return (
    <div className="ph-ledger-controls">
      <div className="ph-ledger__header">
        <div className="ph-ledger__title-group">
          <h2 id="ph-ledger-title" tabIndex={-1}>{t("practice.attempts")}</h2>
          <span className="ph-ledger__count" role="status">
            {loading
              ? t(isOlderPage ? "practice.loading_older" : "practice.loading")
              : (error && !isOlderPage) || invalidFilters
                ? (loadedCount ? t("practice.last_loaded") : "")
                : t("practice.count", { count: formatNumber(loadedCount), total: formatNumber(total) })}
          </span>
        </div>

        <div className="ph-ledger__tools">
          <div className="ph-sort-field">
            <label htmlFor={sortSelectId}>{t("practice.sort.label")}</label>
            <select
              id={sortSelectId}
              value={sort}
              onChange={(event) => onSortChange(event.target.value)}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {t(option.labelKey)}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="ph-filter-toggle"
            aria-expanded={filtersOpen}
            aria-controls={trayId}
            onClick={onToggleFilters}
          >
            <HiOutlineAdjustments aria-hidden="true" />
            <span>{t(filtersOpen ? "practice.filters.hide" : "practice.filters.show")}</span>
            {advancedFilterCount > 0 ? (
              <span className="ph-filter-badge">{formatNumber(advancedFilterCount)}</span>
            ) : null}
            <HiOutlineChevronDown className="ph-filter-toggle__chevron" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="ph-mode-bar">
        <div className="ph-mode-pills" role="group" aria-label={t("practice.filter.mode")}>
          {modeButtons.map((item) => (
            <button
              key={item.value || "all"}
              type="button"
              className="ph-mode-pill"
              aria-pressed={filters.mode === item.value}
              onClick={() => onFilterChange("mode", item.value)}
            >
              <span>{item.label}</span>
              {item.count !== null ? (
                <span className="ph-mode-pill__count">{formatNumber(item.count)}</span>
              ) : null}
            </button>
          ))}
        </div>
      </div>

      <div id={trayId} className="ph-filter-tray" hidden={!filtersOpen}>
        <div className="ph-filter-grid">
          <FilterSelect
            label={t("rb.filter.subject")}
            name="subject"
            value={filters.subject}
            onChange={onFilterChange}
            options={withAllOption(t("practice.filter.all_subjects"), options.subjects)}
          />
          <FilterSelect
            label={t("rb.filter.paper")}
            name="paper"
            value={filters.paper}
            onChange={onFilterChange}
            options={withAllOption(t("practice.filter.all_papers"), options.papers)}
          />
          <FilterSelect
            label={t("practice.filter.chapter")}
            name="chapter"
            value={filters.chapter}
            onChange={onFilterChange}
            options={withAllOption(t("practice.filter.all_chapters"), options.chapters)}
          />
          <FilterSelect
            label={t("practice.filter.topic")}
            name="topic"
            value={filters.topic}
            onChange={onFilterChange}
            options={withAllOption(t("forum.home.all_topics"), options.topics)}
          />

          <div
            className="ph-filter-range"
            role="group"
            aria-label={t("practice.filter.score")}
            aria-describedby={filterError?.range === "score" ? "ph-filter-error" : undefined}
          >
            <FilterInput
              label={t("practice.filter.minimum")}
              name="minPercentage"
              type="number"
              value={filters.minPercentage}
              onChange={onFilterChange}
              suffix="%"
            />
            <FilterInput
              label={t("practice.filter.maximum")}
              name="maxPercentage"
              type="number"
              value={filters.maxPercentage}
              onChange={onFilterChange}
              suffix="%"
            />
          </div>

          <div
            className="ph-filter-range"
            role="group"
            aria-label={t("practice.filter.date")}
            aria-describedby={filterError?.range === "date" ? "ph-filter-error" : undefined}
          >
            <FilterInput
              label={t("practice.filter.from")}
              name="from"
              type="date"
              value={filters.from}
              onChange={onFilterChange}
            />
            <FilterInput
              label={t("practice.filter.to")}
              name="to"
              type="date"
              value={filters.to}
              onChange={onFilterChange}
            />
          </div>
        </div>

        {filterError ? (
          <p id="ph-filter-error" className="ph-inline-error ph-filter-tray__error" lang="en" role="alert">
            {filterError.message}
          </p>
        ) : null}

        <div className="ph-filter-tray__footer">
          <button
            type="button"
            className="ph-reset-button"
            onClick={onClear}
            disabled={activeFilterCount === 0}
          >
            <HiOutlineFilter aria-hidden="true" />
            {t("common.reset_filters")}
          </button>
        </div>
      </div>

      {activeChips.length > 0 ? (
        <div className="ph-active-chips" role="group" aria-label="Active filters">
          {activeChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className="ph-chip"
              onClick={() => onFilterChange(chip.key, "")}
              aria-label={`Remove ${chip.label}`}
            >
              <span>{chip.label}</span>
              <HiOutlineX aria-hidden="true" />
            </button>
          ))}
          <button type="button" className="ph-chip-clear" onClick={onClear}>
            {t("common.clear_filters")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function withAllOption(label, values) {
  return [
    { value: "", label },
    ...values.map((value) => ({ value, label: value }))
  ];
}

function FilterSelect({ label, name, value, onChange, options }) {
  const id = `ph-filter-${name}`;
  return (
    <div className="ph-filter-field">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        name={name}
        value={value}
        autoComplete="off"
        onChange={(event) => onChange(name, event.target.value)}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function FilterInput({ label, name, type, value, onChange, suffix }) {
  const id = `ph-filter-${name}`;
  const numberProps =
    type === "number"
      ? { min: 0, max: 100, step: 1, inputMode: "decimal" }
      : {};

  return (
    <div className="ph-filter-field">
      <label htmlFor={id}>{label}</label>
      <span className="ph-filter-input-wrap">
        <input
          {...numberProps}
          id={id}
          name={name}
          type={type}
          value={value}
          autoComplete="off"
          onChange={(event) => onChange(name, event.target.value)}
        />
        {suffix ? <span aria-hidden="true">{suffix}</span> : null}
      </span>
    </div>
  );
}

function AttemptFeed({
  attempts,
  loading,
  error,
  invalidFilters,
  onRetry,
  activeFilterCount,
  onResetFilters,
  onOpen,
  isOlderPage,
  hasMore,
  onLoadOlder
}) {
  const { t } = useLanguage();
  const listRef = useRef(null);
  const loadMoreRef = useRef(null);
  const previousCount = useRef(0);

  useEffect(() => {
    if (isOlderPage && attempts.length > previousCount.current && document.activeElement === loadMoreRef.current) {
      listRef.current?.children[previousCount.current]?.querySelector("button")?.focus();
    }
    previousCount.current = attempts.length;
  }, [attempts.length, isOlderPage]);

  return (
    <>
      {error && !isOlderPage ? (
        <div className="ph-inline-error ph-inline-error--banner" lang="en">
          <p role="alert">{error}</p>
          {onRetry ? (
            <button type="button" className="ph-reset-button" onClick={onRetry}>
              {t("common.retry")}
            </button>
          ) : null}
        </div>
      ) : null}

      {attempts.length === 0 && loading ? (
        <AttemptFeedLoading />
      ) : attempts.length === 0 ? (
        !error && !invalidFilters ? (
          <AttemptFeedEmpty hasFilters={activeFilterCount > 0} onReset={onResetFilters} />
        ) : null
      ) : (
        <div className="ph-attempt-list" ref={listRef}>
          {attempts.map((attempt) => (
            <AttemptCard
              key={attempt._id}
              attempt={attempt}
              onOpen={onOpen}
            />
          ))}
        </div>
      )}

      {!invalidFilters && (hasMore || isOlderPage) ? (
        <div className="ph-ledger__paging">
          {error && isOlderPage ? (
            <p className="ph-inline-error" role="alert">{t("practice.older_error")}</p>
          ) : null}
          <button
            ref={loadMoreRef}
            className="ph-reset-button"
            type="button"
            aria-disabled={loading || !hasMore}
            onClick={onLoadOlder}
          >
            {t(hasMore ? (error ? "common.retry" : "practice.load_older") : "practice.all_loaded")}
          </button>
        </div>
      ) : null}
    </>
  );
}

function AttemptFeedLoading() {
  return (
    <div className="ph-loading-list" lang="en" role="status">
      <span className="sr-only">Loading practice records</span>
      {[0, 1, 2, 3].map((item) => (
        <div className="ph-loading-row" key={item} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

function AttemptFeedEmpty({ hasFilters, onReset }) {
  const { t } = useLanguage();
  return (
    <div className="ph-empty-state" lang="en">
      <span className="ph-empty-state__icon">
        <HiOutlineSearch aria-hidden="true" />
      </span>
      <h3>{hasFilters ? "No matching attempts" : "No practice attempts yet"}</h3>
      <p>
        {hasFilters
          ? "No practice records match this combination. Clear or adjust a filter to check again."
          : "Complete a mock test or QBank practice and your question-by-question review will appear here."}
      </p>
      <div className="ph-empty-state__actions">
        {hasFilters ? (
          <button type="button" className="ph-reset-button" onClick={onReset}>
            <HiOutlineFilter aria-hidden="true" />
            {t("common.reset_filters")}
          </button>
        ) : (
          <>
            <Link to="/mock-test" className="ph-action-link ph-action-link--primary">
              <HiOutlineClock aria-hidden="true" />
              {t("practice.cta.mock_test")}
            </Link>
            <Link to="/qbank" className="ph-action-link">
              <HiOutlineBookOpen aria-hidden="true" />
              {t("practice.cta.qbank")}
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

function AttemptCard({ attempt, onOpen }) {
  const percentage = Number(attempt.marks?.percentage) || 0;
  const band = getScoreBand(percentage);
  const created = formatDate(attempt.createdAt);
  const title = attempt.title || "Untitled attempt";
  const questionCount = attempt.config?.questionCount || attempt.questions?.length || 0;
  const taxonomy = [attempt.subjects, attempt.papers, attempt.chapters]
    .filter((items) => items?.length)
    .map((items) => items.join(", "))
    .join(" · ");
  const correct = Number(attempt.marks?.correct) || 0;
  const incorrect = Number(attempt.marks?.incorrect) || 0;
  const skipped = Number(attempt.marks?.skipped) || 0;
  const written = Number(attempt.marks?.written) || 0;
  const hasCounts = correct + incorrect + skipped + written > 0;

  return (
    <article className="ph-attempt" lang="en">
      <button
        type="button"
        className="ph-attempt__button"
        onClick={() => onOpen(attempt._id)}
        aria-label={`Review ${title}, score ${formatPercentage(percentage, 1)}`}
        aria-describedby={`ph-attempt-${attempt._id}-date`}
      >
        <span className="ph-attempt__main">
          <span className="ph-attempt__badges">
            <span className={`ph-mode-pill-tag ph-mode-pill-tag--${attempt.mode || "default"}`}>
              {MODE_LABELS[attempt.mode] || attempt.mode || "Practice"}
            </span>
            {attempt.notes ? (
              <span className="ph-note-tag">
                <HiOutlinePencilAlt aria-hidden="true" />
                Note
              </span>
            ) : null}
          </span>
          <strong className="ph-attempt__title">{title}</strong>
          {taxonomy ? <span className="ph-attempt__taxonomy">{taxonomy}</span> : null}
          <span className="ph-attempt__facts">
            <span>
              <HiOutlineClock aria-hidden="true" />
              {formatDuration(attempt.timing?.timeTakenSeconds)}
            </span>
            <span>
              <HiOutlineAcademicCap aria-hidden="true" />
              {formatNumber(questionCount)} question{questionCount === 1 ? "" : "s"}
            </span>
            {hasCounts ? (
              <span className="ph-attempt__tally">
                {correct > 0 ? <span className="ph-tally-good">{formatNumber(correct)} correct</span> : null}
                {incorrect > 0 ? <span className="ph-tally-bad">{formatNumber(incorrect)} wrong</span> : null}
                {skipped > 0 ? <span className="ph-tally-muted">{formatNumber(skipped)} skipped</span> : null}
                {written > 0 ? <span className="ph-tally-written">{formatNumber(written)} written</span> : null}
              </span>
            ) : null}
          </span>
        </span>

        <span className="ph-attempt__date" id={`ph-attempt-${attempt._id}-date`}>
          <span>{created.date}</span>
          {created.time ? <small>{created.time}</small> : null}
        </span>

        <span className="ph-attempt__score">
          <span className="ph-attempt__score-top">
            <span className={`ph-band-pill ph-band-pill--${band.tone}`}>{band.label}</span>
            <strong>{formatPercentage(percentage, 1)}</strong>
          </span>
          <span className="ph-attempt__marks">
            {formatNumber(attempt.marks?.obtained)}/{formatNumber(attempt.marks?.total)} marks
          </span>
        </span>

        <span className="ph-attempt__open" aria-hidden="true">
          <HiOutlineChevronRight />
        </span>
      </button>
    </article>
  );
}

function DrawerShell({ title, kicker, onClose, children }) {
  return (
    <ModalDialog className="ph-drawer" lang="en" onClose={onClose} aria-labelledby="ph-drawer-title">
      <div className="ph-drawer__header">
        <div>
          <span className="ph-section-kicker">{kicker}</span>
          <h2 id="ph-drawer-title">{title}</h2>
        </div>
        <button
          data-initial-focus
          type="button"
          className="ph-icon-button"
          onClick={onClose}
          aria-label="Close attempt review"
        >
          <HiOutlineX aria-hidden="true" />
        </button>
      </div>
      <div className="ph-drawer__body">{children}</div>
    </ModalDialog>
  );
}

function DrawerLoading() {
  return (
    <div className="ph-drawer-loading" role="status">
      <span className="ph-drawer-loading__mark" aria-hidden="true" />
      <strong>Opening the record</strong>
      <span>Collecting question-level feedback…</span>
    </div>
  );
}

function AttemptDetail({ attempt, onSaveNotes, onDelete }) {
  const { t } = useLanguage();
  const percentage = Number(attempt?.marks?.percentage) || 0;
  const band = getScoreBand(percentage);
  const questions = useMemo(() => attempt?.questions || [], [attempt?.questions]);
  const [questionFilter, setQuestionFilter] = useState("all");
  const [noteDraft, setNoteDraft] = useState(attempt?.notes || "");
  const [savingNote, setSavingNote] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const filterTablistRef = useRef(null);
  const cancelDeleteRef = useRef(null);
  const notesInputId = useId();
  const questionPanelId = useId();

  const questionCounts = useMemo(() => {
    const counts = { all: questions.length, incorrect: 0, skipped: 0, correct: 0 };
    questions.forEach((question) => {
      const status = getQuestionStatus(question);
      if (status === "incorrect") counts.incorrect += 1;
      else if (status === "skipped") counts.skipped += 1;
      else if (status === "correct") counts.correct += 1;
    });
    return counts;
  }, [questions]);

  const filteredQuestions = useMemo(() => {
    const indexed = questions.map((question, index) => ({
      question,
      originalIndex: index,
      status: getQuestionStatus(question)
    }));
    if (questionFilter === "all") return indexed;
    return indexed.filter((entry) => entry.status === questionFilter);
  }, [questions, questionFilter]);

  const filterTabs = [
    { key: "all", label: `All (${formatNumber(questionCounts.all)})` },
    { key: "incorrect", label: `Incorrect (${formatNumber(questionCounts.incorrect)})` },
    { key: "skipped", label: `Skipped (${formatNumber(questionCounts.skipped)})` },
    { key: "correct", label: `Correct (${formatNumber(questionCounts.correct)})` }
  ];

  const avgSeconds = attempt?.timing?.averageTimePerQuestion || 0;
  const noteChanged = noteDraft !== (attempt?.notes || "");

  const handleNoteSubmit = async (event) => {
    event.preventDefault();
    if (!noteChanged || savingNote) return;
    setSavingNote(true);
    await onSaveNotes(attempt._id, noteDraft);
    setSavingNote(false);
  };

  const handleRequestDelete = () => {
    setConfirmDelete(true);
    requestAnimationFrame(() => cancelDeleteRef.current?.focus());
  };

  const handleConfirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    const deleted = await onDelete(attempt._id);
    if (!deleted) setDeleting(false);
  };

  return (
    <>
      <section className="ph-detail-summary" aria-label="Attempt summary">
        <DetailMetric
          label="Score"
          value={`${formatNumber(attempt?.marks?.obtained)}/${formatNumber(attempt?.marks?.total)}`}
          detail={`${formatPercentage(percentage, 1)} · ${band.label}`}
        />
        <DetailMetric
          label="Time"
          value={formatDuration(attempt?.timing?.timeTakenSeconds)}
          detail={avgSeconds > 0 ? `${formatDuration(avgSeconds)} / question` : null}
        />
        <DetailMetric
          label="Mode"
          value={MODE_LABELS[attempt?.mode] || attempt?.mode || "Practice"}
          detail={`${formatNumber(questions.length)} question${questions.length === 1 ? "" : "s"}`}
        />
      </section>

      <div className="ph-detail-outcomes">
        <Outcome
          kind="correct"
          icon={<HiOutlineCheckCircle aria-hidden="true" />}
          label="Correct"
          value={formatNumber(attempt?.marks?.correct)}
        />
        <Outcome
          kind="incorrect"
          icon={<HiOutlineXCircle aria-hidden="true" />}
          label="Incorrect"
          value={formatNumber(attempt?.marks?.incorrect)}
        />
        <Outcome
          kind="skipped"
          icon={<HiOutlineMinusCircle aria-hidden="true" />}
          label="Skipped"
          value={formatNumber(attempt?.marks?.skipped)}
        />
        {(attempt?.marks?.written || 0) > 0 ? (
          <Outcome
            kind="written"
            icon={<HiOutlinePencilAlt aria-hidden="true" />}
            label="Written"
            value={formatNumber(attempt?.marks?.written)}
          />
        ) : null}
      </div>

      <form className="ph-notes-card" onSubmit={handleNoteSubmit}>
        <div className="ph-notes-card__header">
          <label htmlFor={notesInputId}>{t("practice.drawer.notes")}</label>
          <span>{noteDraft.length}/{MAX_NOTE_LENGTH}</span>
        </div>
        <textarea
          id={notesInputId}
          rows={2}
          maxLength={MAX_NOTE_LENGTH}
          value={noteDraft}
          onChange={(event) => setNoteDraft(event.target.value)}
          placeholder="Jot down formulas, mistakes to revisit, or takeaways from this session…"
        />
        <div className="ph-notes-card__footer">
          <button
            type="submit"
            className="ph-reset-button"
            disabled={!noteChanged || savingNote}
          >
            <HiOutlineCheck aria-hidden="true" />
            {savingNote ? "Saving…" : t("practice.drawer.save_note")}
          </button>
        </div>
      </form>

      <div className="ph-detail-section-heading">
        <div>
          <span className="ph-section-kicker">Question breakdown</span>
          <h3>{questions.length} review item{questions.length === 1 ? "" : "s"}</h3>
        </div>
        {questions.length > 0 ? (
          <div
            ref={filterTablistRef}
            className="ph-question-tabs"
            role="tablist"
            aria-label="Filter questions by outcome"
          >
            {filterTabs.map((tab, index) => (
              <button
                key={tab.key}
                id={`ph-qtab-${tab.key}`}
                type="button"
                role="tab"
                aria-selected={questionFilter === tab.key}
                aria-controls={questionPanelId}
                tabIndex={questionFilter === tab.key ? 0 : -1}
                className="ph-question-tab"
                onClick={() => setQuestionFilter(tab.key)}
                onKeyDown={(event) => handleLinearArrowKeys(
                  event,
                  filterTablistRef.current,
                  '[role="tab"]',
                  (nextIdx) => setQuestionFilter(filterTabs[nextIdx].key)
                )}
                data-index={index}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      <div
        id={questionPanelId}
        role="tabpanel"
        aria-labelledby={questions.length > 0 ? `ph-qtab-${questionFilter}` : undefined}
      >
        {questions.length === 0 ? (
          <p className="ph-question-empty">No question details were saved for this attempt.</p>
        ) : filteredQuestions.length === 0 ? (
          <p className="ph-question-empty">No {questionFilter} questions in this attempt.</p>
        ) : (
          <div className="ph-question-list">
            {filteredQuestions.map(({ question, originalIndex }) => (
              <QuestionReview
                key={question._id || originalIndex}
                question={question}
                index={originalIndex}
              />
            ))}
          </div>
        )}
      </div>

      <footer className="ph-drawer__footer">
        {!confirmDelete ? (
          <>
            <p>Deleting removes this record from your progress totals.</p>
            <button
              type="button"
              className="ph-delete-button"
              onClick={handleRequestDelete}
            >
              <HiOutlineTrash aria-hidden="true" />
              Delete record
            </button>
          </>
        ) : (
          <div className="ph-delete-confirm" role="alert">
            <p>Permanently remove this attempt from your history and statistics?</p>
            <div className="ph-delete-confirm__actions">
              <button
                ref={cancelDeleteRef}
                type="button"
                className="ph-reset-button"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="ph-delete-button ph-delete-button--solid"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                <HiOutlineTrash aria-hidden="true" />
                {deleting ? "Deleting…" : "Confirm delete"}
              </button>
            </div>
          </div>
        )}
      </footer>
    </>
  );
}

function DetailMetric({ label, value, detail }) {
  return (
    <div className="ph-detail-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail ? <small>{detail}</small> : null}
    </div>
  );
}

function Outcome({ kind, icon, label, value }) {
  return (
    <div className={`ph-outcome ph-outcome--${kind}`}>
      {icon}
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function QuestionReview({ question, index }) {
  const status = getQuestionStatus(question);
  const statusLabel = status === "written"
    ? "Written"
    : status.charAt(0).toUpperCase() + status.slice(1);
  const snapshot = question.snapshot || {};
  const options = snapshot.options || [];
  const selectedIndex = Number.isInteger(question.selectedIndex) ? question.selectedIndex : null;
  const correctIndex = Number.isInteger(snapshot.correctIndex) && snapshot.correctIndex >= 0
    ? snapshot.correctIndex
    : options.findIndex((option) => option?.isCorrect);
  const selectedAnswer = selectedIndex !== null ? options[selectedIndex]?.text : null;
  const correctAnswer = correctIndex >= 0 ? options[correctIndex]?.text : null;
  const questionImage = getSafeImageUrl(snapshot.imageUrl);
  const writtenImage = /^data:image\/(png|jpeg|webp|gif);base64,/i.test(question.writtenImageBase64 || "")
    ? question.writtenImageBase64
    : null;
  const cqParts = snapshot.cq?.parts || [];
  const StatusIcon = status === "correct"
    ? HiOutlineCheckCircle
    : status === "incorrect"
      ? HiOutlineXCircle
      : status === "written"
        ? HiOutlinePencilAlt
        : HiOutlineMinusCircle;

  return (
    <article className={`ph-question ph-question--${status}`}>
      <header className="ph-question__header">
        <span className="ph-question__number">Q{String(index + 1).padStart(2, "0")}</span>
        <span className="ph-question__status">
          <StatusIcon aria-hidden="true" />
          {statusLabel}
        </span>
        <span className="ph-question__score">
          {formatNumber(question.score)}
          <small> / {formatNumber(question.maxScore)}</small>
        </span>
      </header>

      {[question.subject, question.paper, question.chapter, question.topic].some(Boolean) ? (
        <div className="ph-question__taxonomy">
          {[question.subject, question.paper, question.chapter, question.topic]
            .filter(Boolean)
            .map((item) => (
              <span key={item}>{item}</span>
            ))}
        </div>
      ) : null}

      {snapshot.questionText ? (
        <RichText
          className="ph-question__text"
          text={snapshot.questionText}
        />
      ) : null}

      {questionImage ? (
        <img
          className="ph-question__stem-image"
          src={questionImage}
          alt={`Question ${index + 1} illustration`}
          loading="lazy"
        />
      ) : null}

      {snapshot.cq?.description || cqParts.length > 0 ? (
        <div className="ph-question__cq">
          {snapshot.cq?.description ? <RichText text={snapshot.cq.description} /> : null}
          {cqParts.length > 0 ? (
            <ol className="ph-question__cq-parts">
              {cqParts.map((part, partIdx) => (
                <li key={partIdx}>
                  {part.label ? <strong>{part.label}</strong> : null}
                  <RichText text={part.text} />
                </li>
              ))}
            </ol>
          ) : null}
        </div>
      ) : null}

      {options.length > 0 ? (
        <ul className="ph-question__options" aria-label={`Options for question ${index + 1}`}>
          {options.map((option, optIdx) => {
            const isSelected = selectedIndex === optIdx;
            const isCorrectOpt = correctIndex === optIdx || Boolean(option?.isCorrect);
            const optionState = isCorrectOpt
              ? "correct"
              : isSelected
                ? "incorrect"
                : "neutral";

            return (
              <li
                key={optIdx}
                className={`ph-question__option ph-question__option--${optionState}`}
                data-selected={isSelected}
              >
                <span className="ph-question__option-key">
                  {OPTION_LETTERS[optIdx] || optIdx + 1}
                </span>
                <div className="ph-question__option-body">
                  <RichText text={option?.text || ""} />
                </div>
                <span className="ph-question__option-tag">
                  {isSelected && isCorrectOpt ? (
                    <>
                      <HiOutlineCheckCircle aria-hidden="true" />
                      Your answer (Correct)
                    </>
                  ) : isSelected ? (
                    <>
                      <HiOutlineXCircle aria-hidden="true" />
                      Your answer
                    </>
                  ) : isCorrectOpt ? (
                    <>
                      <HiOutlineCheckCircle aria-hidden="true" />
                      Correct answer
                    </>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <>
          {(selectedAnswer || question.writtenText || writtenImage) ? (
            <div className="ph-question__feedback">
              <span className="ph-question__feedback-label">Your answer</span>
              {(selectedAnswer || question.writtenText) ? (
                <RichText text={selectedAnswer || question.writtenText} />
              ) : null}
              {writtenImage ? (
                <img
                  className="ph-question__answer-image"
                  src={writtenImage}
                  alt="Your handwritten response"
                  loading="lazy"
                />
              ) : null}
            </div>
          ) : null}
          {correctAnswer ? (
            <div className="ph-question__feedback">
              <span className="ph-question__feedback-label">Correct answer</span>
              <RichText text={correctAnswer} />
            </div>
          ) : null}
        </>
      )}

      {options.length > 0 && (question.writtenText || writtenImage) ? (
        <div className="ph-question__feedback">
          <span className="ph-question__feedback-label">Your written work</span>
          {question.writtenText ? <RichText text={question.writtenText} /> : null}
          {writtenImage ? (
            <img
              className="ph-question__answer-image"
              src={writtenImage}
              alt="Your handwritten response"
              loading="lazy"
            />
          ) : null}
        </div>
      ) : null}

      {snapshot.solution ? (
        <div className="ph-question__feedback ph-question__feedback--solution">
          <span className="ph-question__feedback-label">
            <HiOutlineLightningBolt aria-hidden="true" />
            Solution
          </span>
          <RichText text={snapshot.solution} />
        </div>
      ) : null}

      {question.aiFeedback ? (
        <div className="ph-question__feedback ph-question__feedback--ai">
          <span className="ph-question__feedback-label">
            <HiOutlineSparkles aria-hidden="true" />
            AI feedback
          </span>
          <RichText text={question.aiFeedback} />
        </div>
      ) : null}
    </article>
  );
}

function RichText({ className = "", text }) {
  const html = useMemo(() => renderMarkdownWithMath(text), [text]);
  return (
    <div
      className={`ph-rich-text ${className}`}
      dangerouslySetInnerHTML={html}
    />
  );
}
