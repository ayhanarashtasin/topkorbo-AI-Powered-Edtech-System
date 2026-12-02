/**
 * Practice History
 * A study ledger for reviewing attempts, spotting patterns, and choosing
 * what to practise next.
 */

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState
} from "react";
import {
  HiOutlineAcademicCap,
  HiOutlineCheckCircle,
  HiOutlineChevronRight,
  HiOutlineClock,
  HiOutlineFilter,
  HiOutlineMinusCircle,
  HiOutlineSearch,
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
  listMyAttempts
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
const ATTEMPTS_PAGE_SIZE = 100;

function getInitialFilters() {
  if (typeof window === "undefined") return { ...EMPTY_FILTERS };
  const searchParams = new URLSearchParams(window.location.search);
  const initialFilters = { ...EMPTY_FILTERS };
  FILTER_KEYS.forEach((key) => {
    initialFilters[key] = searchParams.get(key) || "";
  });
  return initialFilters;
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
  if (from && to && from > to) return { range: "date", message: "The start date must be before or equal to the end date." };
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
  const [drawer, setDrawer] = useState({ status: "closed", attempt: null });
  const drawerRequestRef = useRef(0);
  const filterError = useMemo(() => validateFilters(filters), [filters]);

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
    if (filterError) return;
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
          sort: "-createdAt -_id"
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
  }, [filters, filterError, listRevision, offset]);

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
    window.history.replaceState(window.history.state, "", url);
  }, [filters]);

  const filterOptions = useMemo(() => Object.fromEntries(
    [["subjects", "subject"], ["papers", "paper"], ["chapters", "chapter"], ["topics", "topic"]]
      .map(([plural, singular]) => [plural, [...new Set([
        ...(stats?.filterOptions?.[plural] || []),
        ...attempts.flatMap((attempt) => attempt[plural] || []),
        filters[singular]
      ].filter(Boolean))].sort()])
  ), [attempts, filters, stats]);

  const activeFilterCount = Object.values(filters).filter(Boolean).length;

  const handleFilterChange = (name, value) => {
    if (filters[name] === value) return;
    setListError("");
    setLoading(true);
    setOffset(0);
    setNextOffset(0);
    setFilters((current) => ({ ...current, [name]: value }));
  };

  const clearFilters = () => {
    setListError("");
    setLoading(true);
    setOffset(0);
    setNextOffset(0);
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

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this attempt? This cannot be undone.")) return;

    try {
      await deleteAttempt(id);
    } catch {
      toast.error("Delete failed");
      return;
    }

    closeDrawer();
    toast.success("Attempt deleted");
    setAttempts((records) => records.filter((attempt) => attempt._id !== id));
    setTotal((count) => Math.max(0, count - 1));
    setOffset(0);
    setNextOffset(0);
    refreshAttempts();
    refreshStats();
  };

  return (
    <React.Fragment>
      <div className="dashboard-container practice-history-page">
        <a className="ph-skip-link" href="#practice-history-content">
          {t('practice.skip')}
        </a>
        <Sidebar user={user} activeTab="practice-history" />

         <main id="practice-history-content" className="practice-history-main" tabIndex={-1}>
           <header className="ph-page-heading">
             <h1>{t('practice.title')}</h1>
             <p>{t('practice.description')}</p>
          </header>

          <div className="ph-workspace">
             <aside className="ph-control-rail" aria-label={t('practice.controls')}>
              <FilterPanel
                filters={filters}
                options={filterOptions}
                activeCount={activeFilterCount}
                error={filterError}
                onChange={handleFilterChange}
                onClear={clearFilters}
              />
            </aside>

            <AttemptFeed
              attempts={attempts}
              total={total}
              loading={loading && !filterError}
              error={listError}
              invalidFilters={Boolean(filterError)}
              onRetry={!filterError && listError ? refreshAttempts : undefined}
              activeFilterCount={activeFilterCount}
              onOpen={openDetail}
              isOlderPage={offset > 0}
              hasMore={nextOffset > 0 && nextOffset < total}
              onLoadOlder={loadOlderAttempts}
            />
          </div>
          <section className="ph-statistics" aria-labelledby="ph-statistics-title">
             <h2 id="ph-statistics-title" tabIndex={-1}>{t('practice.statistics')}</h2>
            {statsError && (
               <div className="ph-inline-error" lang="en">
                <p role="alert">{statsError}</p>
                <button type="button" className="ph-reset-button" onClick={refreshStats}>Try again</button>
              </div>
            )}
            {stats ? (
              <>
                <LearningLedgerHero stats={stats} />
                <SubjectSignals subjects={stats.bySubject || []} />
              </>
             ) : !statsError && <p role="status" lang="en">Loading practice statistics…</p>}
          </section>
        </main>

        {drawer.status !== "closed" ? (
          <DrawerShell
            title={
              drawer.status === "ready"
                ? drawer.attempt?.title || "Attempt review"
                : "Opening attempt"
            }
            onClose={closeDrawer}
          >
            {drawer.status === "loading" ? (
              <DrawerLoading />
            ) : (
              <AttemptDetail
                attempt={drawer.attempt}
                onDelete={handleDelete}
              />
            )}
          </DrawerShell>
        ) : null}
      </div>
    </React.Fragment>
  );
}

function LearningLedgerHero({ stats }) {
  const overall = stats?.overall || EMPTY_OVERALL;
  const accuracy = percentageFromRatio(overall.accuracy);
  const momentumDays = useMemo(
    () => buildMomentumDays(stats?.last14Days || []),
    [stats?.last14Days]
  );

  return (
    <div className="ph-statistics__metrics" lang="en">
      <div className="ph-accuracy-analysis">
        <div className="ph-accuracy">
          <span className="ph-accuracy__label">Overall accuracy</span>
          <strong>{formatPercentage(accuracy, 1)}</strong>
          <span>
            {formatNumber(overall.correctQuestions)} correct of{" "}
            {formatNumber(overall.attemptedQuestions)} answered
          </span>
        </div>
        <MomentumRail days={momentumDays} />
      </div>

      <dl className="ph-metric-strip">
        <div><dt>Attempts logged</dt><dd>{formatNumber(overall.totalAttempts)}</dd></div>
        <div><dt>Marks earned</dt><dd>{formatNumber(overall.totalObtained)}/{formatNumber(overall.totalPossible)}</dd></div>
        <div><dt>Study time</dt><dd>{formatDuration(overall.totalTimeSeconds)}</dd></div>
        <div><dt>Questions seen</dt><dd>{formatNumber(overall.totalQuestions)}</dd></div>
      </dl>
    </div>
  );
}

function MomentumRail({ days }) {
  const [selectedDate, setSelectedDate] = useState("");
  const selectedDay = days.find((day) => day.key === selectedDate)
    || days.findLast((day) => day.count > 0)
    || days.at(-1);

  return (
    <section className="ph-momentum" aria-labelledby="ph-momentum-title">
      <h3 id="ph-momentum-title">Average score over 14 days</h3>
      <div className="ph-momentum__plot" aria-hidden="true">
        <div className="ph-momentum__scale"><span>100%</span><span>50%</span><span>0%</span></div>
        <div className="ph-momentum__chart">
          {days.map((day) => (
            <div
              className="ph-momentum__day"
              key={day.key}
              data-selected={day === selectedDay}
              data-empty={!day.count}
              title={`${day.dateLabel}: ${day.count ? formatPercentage(day.average) : "No attempts"}`}
            >
              <span className="ph-momentum__bar" style={{ "--ph-bar-height": `${day.average}%` }} />
            </div>
          ))}
        </div>
        <div className="ph-momentum__dates"><span>{days[0].label}</span><span>{days.at(-1).label}</span></div>
      </div>
      <div className="ph-momentum__inspector">
        <label htmlFor="ph-trend-day">Inspect a day (UTC)</label>
        <select id="ph-trend-day" value={selectedDay.key} onChange={(event) => setSelectedDate(event.target.value)}>
          {days.map((day) => <option key={day.key} value={day.key}>{day.dateLabel}</option>)}
        </select>
        <output htmlFor="ph-trend-day">
          {selectedDay.count
            ? `${formatPercentage(selectedDay.average)} average · ${formatNumber(selectedDay.count)} ${selectedDay.count === 1 ? "attempt" : "attempts"}`
            : "No attempts"}
        </output>
      </div>
    </section>
  );
}

function FilterPanel({ filters, options, activeCount, error, onChange, onClear }) {
  const { t } = useLanguage();
  const disclosure = useRef(null);
  const modeOptions = [
    { value: "", label: t('practice.filter.all_modes') },
    ...Object.keys(MODE_LABELS).map((value) => ({ value, label: t(`practice.mode.${value}`) }))
  ];
  useEffect(() => {
    if (error) disclosure.current.open = true;
  }, [error]);

  return (
    <details ref={disclosure} className="ph-index-card">
      <summary className="ph-index-card__header">
        <strong>{t('common.filters')}</strong>
        {activeCount > 0 && <span className="ph-filter-count">{t('practice.filters_active', { count: activeCount })}</span>}
      </summary>

      <div className="ph-filter-group">
        <span className="ph-filter-group__label">{t('practice.filter.source')}</span>
        <FilterSelect
          label={t('practice.filter.mode')}
          name="mode"
          value={filters.mode}
          onChange={onChange}
          options={modeOptions}
        />
        <FilterSelect
          label={t('rb.filter.subject')}
          name="subject"
          value={filters.subject}
          onChange={onChange}
          options={withAllOption(t('practice.filter.all_subjects'), options.subjects)}
        />
        <FilterSelect
          label={t('rb.filter.paper')}
          name="paper"
          value={filters.paper}
          onChange={onChange}
          options={withAllOption(t('practice.filter.all_papers'), options.papers)}
        />
        <FilterSelect
          label={t('practice.filter.chapter')}
          name="chapter"
          value={filters.chapter}
          onChange={onChange}
          options={withAllOption(t('practice.filter.all_chapters'), options.chapters)}
        />
        <FilterSelect
          label={t('practice.filter.topic')}
          name="topic"
          value={filters.topic}
          onChange={onChange}
          options={withAllOption(t('forum.home.all_topics'), options.topics)}
        />
      </div>

      <div className="ph-filter-group">
        <span className="ph-filter-group__label">{t('practice.filter.score')}</span>
        <div className="ph-filter-split" role="group" aria-label={t('practice.filter.score')} aria-describedby={error?.range === "score" ? "ph-filter-error" : undefined}>
          <FilterInput
            label={t('practice.filter.minimum')}
            name="minPercentage"
            type="number"
            value={filters.minPercentage}
            onChange={onChange}
            suffix="%"
          />
          <FilterInput
            label={t('practice.filter.maximum')}
            name="maxPercentage"
            type="number"
            value={filters.maxPercentage}
            onChange={onChange}
            suffix="%"
          />
        </div>
        {error?.range === "score" && <p id="ph-filter-error" className="ph-inline-error" lang="en" role="alert">{error.message}</p>}
      </div>

      <div className="ph-filter-group">
        <span className="ph-filter-group__label">{t('practice.filter.date')}</span>
        <div className="ph-filter-split" role="group" aria-label={t('practice.filter.date')} aria-describedby={error?.range === "date" ? "ph-filter-error" : undefined}>
          <FilterInput
            label={t('practice.filter.from')}
            name="from"
            type="date"
            value={filters.from}
            onChange={onChange}
          />
          <FilterInput
            label={t('practice.filter.to')}
            name="to"
            type="date"
            value={filters.to}
            onChange={onChange}
          />
        </div>
        {error?.range === "date" && <p id="ph-filter-error" className="ph-inline-error" lang="en" role="alert">{error.message}</p>}
      </div>

      <div className="ph-index-card__footer">
        <button
          type="button"
          className="ph-reset-button"
          onClick={onClear}
          disabled={activeCount === 0}
        >
          <HiOutlineFilter aria-hidden="true" />
          {t('common.reset_filters')}
        </button>
      </div>
    </details>
  );
}

function withAllOption(label, values) {
  return [
    { value: "", label },
    ...values.map((value) => ({ value, label: value }))
  ];
}

function FilterSelect({ label, name, value, onChange, options }) {
  const id = 'ph-filter-' + name;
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
  const id = 'ph-filter-' + name;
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

function SubjectSignals({ subjects }) {
  const focusSubjects = [...subjects]
    .sort((first, second) => (first.accuracy || 0) - (second.accuracy || 0))
    .slice(0, 4);

  return (
    <section className="ph-signal-card" lang="en" aria-labelledby="ph-signal-title">
      <div className="ph-signal-card__heading">
        <h3 id="ph-signal-title">Subjects to revise</h3>
      </div>

      {focusSubjects.length > 0 ? (
        <div className="ph-signal-list">
          {focusSubjects.map((subject) => {
            const accuracy = percentageFromRatio(subject.accuracy);
            return (
              <div className="ph-signal" key={subject._id || "Uncategorised"}>
                <div className="ph-signal__copy">
                  <span>{subject._id || "Uncategorised"}</span>
                  <strong>{formatPercentage(accuracy)}</strong>
                </div>
                <span className="ph-signal__attempts">
                  {formatNumber(subject.attempts)} attempt{subject.attempts === 1 ? "" : "s"}
                </span>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="ph-signal-card__empty">
          Subject signals appear after your first completed practice.
        </p>
      )}
    </section>
  );
}

function AttemptFeed({
  attempts, total, loading, error, invalidFilters, onRetry, activeFilterCount, onOpen,
  isOlderPage, hasMore, onLoadOlder
}) {
  const { t } = useLanguage();
  const listRef = useRef(null);
  const loadMoreRef = useRef(null);
  const previousCount = useRef(0);

  useEffect(() => {
    if (isOlderPage && attempts.length > previousCount.current && document.activeElement === loadMoreRef.current) {
      listRef.current?.children[previousCount.current]?.querySelector('button')?.focus();
    }
    previousCount.current = attempts.length;
  }, [attempts.length, isOlderPage]);

  return (
    <section className="ph-ledger" aria-labelledby="ph-ledger-title">
      <div className="ph-ledger__header">
        <h2 id="ph-ledger-title">{t('practice.attempts')}</h2>
        <div className="ph-ledger__tools">
          <span className="ph-ledger__count" role="status">
            {loading ? t(isOlderPage ? 'practice.loading_older' : 'practice.loading') : (error && !isOlderPage) || invalidFilters
              ? (attempts.length ? t('practice.last_loaded') : '')
              : t('practice.count', { count: formatNumber(attempts.length), total: formatNumber(total) })}
          </span>
          <a href="#ph-statistics-title">{t('practice.statistics')}</a>
        </div>
      </div>

      {error && !isOlderPage && (
        <div className="ph-inline-error" lang="en">
          <p role="alert">{error}</p>
          {onRetry && <button type="button" className="ph-reset-button" onClick={onRetry}>Try again</button>}
        </div>
      )}
      {attempts.length === 0 && loading ? (
        <AttemptFeedLoading />
      ) : attempts.length === 0 ? (
        !error && !invalidFilters && <AttemptFeedEmpty hasFilters={activeFilterCount > 0} />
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
      {!invalidFilters && (hasMore || isOlderPage) && (
        <div className="ph-ledger__paging">
          {error && isOlderPage && <p className="ph-inline-error" role="alert">{t('practice.older_error')}</p>}
          <button
            ref={loadMoreRef}
            className="ph-reset-button"
            type="button"
            aria-disabled={loading || !hasMore}
            onClick={onLoadOlder}
          >
            {t(hasMore ? (error ? 'common.retry' : 'practice.load_older') : 'practice.all_loaded')}
          </button>
        </div>
      )}
    </section>
  );
}

function AttemptFeedLoading() {
  return (
    <div className="ph-loading-list" lang="en" role="status">
      <span className="sr-only">Loading practice records</span>
      {[0, 1, 2].map((item) => (
        <div className="ph-loading-row" key={item} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      ))}
    </div>
  );
}

function AttemptFeedEmpty({ hasFilters }) {
  return (
    <div className="ph-empty-state" lang="en">
      <span className="ph-empty-state__icon">
        <HiOutlineSearch aria-hidden="true" />
      </span>
      <h3>{hasFilters ? "No matching attempts" : "No practice attempts yet"}</h3>
      <p>
        {hasFilters
          ? "No practice records match this combination. Reset a filter and check again."
          : "Complete a mock test or QBank practice and its review will appear here."}
      </p>
    </div>
  );
}

function AttemptCard({ attempt, onOpen }) {
  const percentage = Number(attempt.marks?.percentage) || 0;
  const created = formatDate(attempt.createdAt);
  const title = attempt.title || "Untitled attempt";
  const questionCount =
    attempt.config?.questionCount || attempt.questions?.length || 0;
  const taxonomy = [attempt.subjects, attempt.papers, attempt.chapters]
    .filter((items) => items?.length)
    .map((items) => items.join(", "))
    .join(" · ");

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
          <span className="ph-mode-label">
            {MODE_LABELS[attempt.mode] || attempt.mode || "Practice"}
          </span>
          <strong className="ph-attempt__title">{title}</strong>
          {taxonomy && <span className="ph-attempt__taxonomy">{taxonomy}</span>}
          <span className="ph-attempt__facts">
            <span>
              <HiOutlineClock aria-hidden="true" />
              {formatDuration(attempt.timing?.timeTakenSeconds)}
            </span>
            <span>
              <HiOutlineAcademicCap aria-hidden="true" />
              {formatNumber(questionCount)} question{questionCount === 1 ? "" : "s"}
            </span>
          </span>
        </span>

        <span className="ph-attempt__date" id={`ph-attempt-${attempt._id}-date`}>
          <span>{created.date}</span>
          <small>{created.time}</small>
        </span>

        <span className="ph-attempt__score">
          <strong>{formatPercentage(percentage, 1)}</strong>
          <span>
            {formatNumber(attempt.marks?.obtained)}/
            {formatNumber(attempt.marks?.total)} marks
          </span>
        </span>

        <span className="ph-attempt__open" aria-hidden="true">
          <HiOutlineChevronRight />
        </span>
      </button>
    </article>
  );
}

function DrawerShell({ title, onClose, children }) {
  return (
    <ModalDialog className="ph-drawer" lang="en" onClose={onClose} aria-labelledby="ph-drawer-title">
        <div className="ph-drawer__header">
          <div>
            <span className="ph-section-kicker">Attempt review</span>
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

function AttemptDetail({ attempt, onDelete }) {
  const percentage = Number(attempt?.marks?.percentage) || 0;
  const questions = attempt?.questions || [];

  return (
    <>
      <section className="ph-detail-summary" aria-label="Attempt summary">
        <DetailMetric
          label="Score"
          value={`${formatNumber(attempt?.marks?.obtained)}/${formatNumber(attempt?.marks?.total)}`}
          detail={formatPercentage(percentage, 1)}
        />
        <DetailMetric
          label="Time"
          value={formatDuration(attempt?.timing?.timeTakenSeconds)}
        />
        <DetailMetric
          label="Mode"
          value={MODE_LABELS[attempt?.mode] || attempt?.mode || "Practice"}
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
      </div>

      <div className="ph-detail-section-heading">
        <span className="ph-section-kicker">Question breakdown</span>
        <h3>{questions.length} review item{questions.length === 1 ? "" : "s"}</h3>
      </div>

      {questions.length > 0 ? (
        <div className="ph-question-list">
          {questions.map((question, index) => (
            <QuestionReview
              key={question._id || index}
              question={question}
              index={index}
            />
          ))}
        </div>
      ) : (
        <p className="ph-question-empty">No question details were saved for this attempt.</p>
      )}

      <footer className="ph-drawer__footer">
        <p>Deleting removes this record from your progress totals.</p>
        <button
          type="button"
          className="ph-delete-button"
          onClick={() => onDelete(attempt._id)}
        >
          <HiOutlineTrash aria-hidden="true" />
          Delete record
        </button>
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
  const status = !question.isAttempted
    ? "skipped"
    : question.isCorrect
      ? "correct"
      : "incorrect";
  const statusLabel = status.charAt(0).toUpperCase() + status.slice(1);
  const snapshot = question.snapshot || {};
  const options = snapshot.options || [];
  const selectedAnswer = Number.isInteger(question.selectedIndex) ? options[question.selectedIndex]?.text : null;
  const correctAnswer = options[snapshot.correctIndex]?.text || options.find((option) => option.isCorrect)?.text;
  const writtenImage = /^data:image\/(png|jpeg|webp|gif);base64,/i.test(question.writtenImageBase64 || "")
    ? question.writtenImageBase64
    : null;

  return (
    <article className={`ph-question ph-question--${status}`}>
      <header className="ph-question__header">
        <span className="ph-question__number">Q{String(index + 1).padStart(2, "0")}</span>
        <span className="ph-question__status">{statusLabel}</span>
        <span className="ph-question__score">
          {formatNumber(question.score)}
          <small> / {formatNumber(question.maxScore)}</small>
        </span>
      </header>

      <div className="ph-question__taxonomy">
        {[question.subject, question.paper, question.chapter, question.topic]
          .filter(Boolean)
          .map((item) => (
            <span key={item}>{item}</span>
          ))}
      </div>

      {question.snapshot?.questionText ? (
        <RichText
          className="ph-question__text"
          text={question.snapshot.questionText}
        />
      ) : null}

      {(selectedAnswer || question.writtenText || writtenImage) && (
        <div className="ph-question__feedback">
          <span className="ph-question__feedback-label">Your answer</span>
          {(selectedAnswer || question.writtenText) && <RichText text={selectedAnswer || question.writtenText} />}
          {writtenImage && <img className="ph-question__answer-image" src={writtenImage} alt="Your handwritten response" loading="lazy" />}
        </div>
      )}
      {correctAnswer && (
        <div className="ph-question__feedback">
          <span className="ph-question__feedback-label">Correct answer</span>
          <RichText text={correctAnswer} />
        </div>
      )}
      {snapshot.solution && (
        <div className="ph-question__feedback">
          <span className="ph-question__feedback-label">Solution</span>
          <RichText text={snapshot.solution} />
        </div>
      )}
      {question.aiFeedback ? (
        <div className="ph-question__feedback">
          <span className="ph-question__feedback-label">AI feedback</span>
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
