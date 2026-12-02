import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  LuArrowRight,
  LuAward,
  LuBookOpen,
  LuCircleCheck,
  LuClipboardCheck,
  LuFlame,
  LuMinus,
  LuRotateCw,
  LuTarget,
  LuTrendingDown,
  LuTrendingUp,
  LuTrophy
} from 'react-icons/lu';
import { computeActivitySummary, getHeatLevel } from '../../utils/dashboardAnalytics';
import { animateCounter, animateSvgStroke } from '../../utils/studentMotion';
import { useLanguage } from '../../hooks/useLanguage';
import './StudentDashboardSections.css';

const RATING_TIERS = [
  { name: 'Newbie', min: 0, tone: 'neutral' },
  { name: 'Pupil', min: 1200, tone: 'good' },
  { name: 'Specialist', min: 1400, tone: 'info' },
  { name: 'Expert', min: 1600, tone: 'accent' },
  { name: 'Candidate Master', min: 1900, tone: 'warn' },
  { name: 'Master', min: 2100, tone: 'accent' },
  { name: 'International Master', min: 2300, tone: 'bad' },
  { name: 'Grandmaster', min: 2400, tone: 'bad' }
];

const MODE_LABELS = {
  mock_test: 'Mock test',
  qbank_practice: 'QBank',
  inline_qbank: 'Inline QBank',
  free_practice: 'Free practice'
};

const WEEKDAY_LABELS = [['Mon', 1], ['Wed', 3], ['Fri', 5]];
const HEAT_LEVELS = [0, 1, 2, 3, 4];

const number = new Intl.NumberFormat();
const signedNumber = new Intl.NumberFormat(undefined, { signDisplay: 'exceptZero' });
const shortDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });
const fullDate = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric' });
const calendarDate = new Intl.DateTimeFormat('en', {
  month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'
});

function getInitials(name) {
  return (name || 'Student')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || 'S';
}

function getTierProgress(rating) {
  let index = 0;
  for (let i = 0; i < RATING_TIERS.length; i += 1) {
    if (rating >= RATING_TIERS[i].min) index = i;
  }
  const current = RATING_TIERS[index];
  const next = RATING_TIERS[index + 1] || null;
  if (!next) {
    return { current, next: null, remaining: 0, percent: 100 };
  }
  const span = Math.max(1, next.min - current.min);
  const percent = Math.max(0, Math.min(100, Math.round(((rating - current.min) / span) * 100)));
  return {
    current,
    next,
    remaining: Math.max(0, next.min - rating),
    percent
  };
}

function normalizeRating(value, fallback = 0) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

function formatContestDate(date, formatter = shortDate) {
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) ? formatter.format(timestamp) : 'Date unavailable';
}

function formatStudyDuration(seconds = 0) {
  const total = Math.max(0, Math.round(Number(seconds) || 0));
  if (total <= 0) return '';
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return '<1m';
}

function getAccuracyTone(percent) {
  if (percent >= 75) return { tone: 'good', label: 'Strong' };
  if (percent >= 50) return { tone: 'warn', label: 'Steady' };
  return { tone: 'bad', label: 'Needs focus' };
}

function AnimatedNumber({ value, suffix = '' }) {
  const ref = useRef(null);
  const formatted = `${number.format(value)}${suffix}`;

  useEffect(() => {
    if (!Number.isFinite(Number(value)) || Number(value) <= 0) return undefined;
    return animateCounter(
      ref.current,
      value,
      (v) => `${number.format(Math.round(v))}${suffix}`,
      { duration: 640, delay: 0 }
    );
  }, [value, suffix]);

  return <strong ref={ref} className="ns-num">{formatted}</strong>;
}

function ProgressStatus({ resource, label, compact = false }) {
  const { t } = useLanguage();
  const isError = resource.status === 'error';
  const retryText = t('common.retry');

  return (
    <div className={`study-record__status${compact ? ' study-record__status--compact' : ''}`}>
      <p role={isError ? 'status' : undefined}>
        {t(isError ? 'dashboard.progress_unavailable' : 'dashboard.progress_loading')}
      </p>
      {isError && (
        <button
          type="button"
          className="study-record__retry"
          aria-label={label ? `${retryText} ${label}` : undefined}
          onClick={(event) => {
            event.currentTarget.closest('.study-record__kpi, .study-record__panel')
              ?.querySelector('dt, h2')?.focus({ preventScroll: true });
            resource.retry();
          }}
        >
          <LuRotateCw size={14} aria-hidden="true" />
          <span>{retryText}</span>
        </button>
      )}
    </div>
  );
}

export const StudentProfileSection = memo(function StudentProfileSection({
  user,
  practiceStats,
  rating,
  activity,
  analytics
}) {
  const { t } = useLanguage();
  const overall = practiceStats.data?.overall || {};
  const ratingData = rating.data || {};
  const progressStats = analytics?.stats;
  const activitySummary = useMemo(
    () => computeActivitySummary(analytics?.weeks),
    [analytics?.weeks]
  );

  const currentRating = normalizeRating(ratingData.current);
  const maxRating = normalizeRating(ratingData.max, currentRating);
  const tierInfo = getTierProgress(currentRating);
  const solved = typeof overall.correctQuestions === 'number'
    ? overall.correctQuestions
    : progressStats?.solvedAllTime ?? 0;
  const contestsPlayed = ratingData.contestsPlayed || 0;
  const accuracy = Math.round((overall.accuracy || 0) * 100);
  const studyDuration = formatStudyDuration(overall.totalTimeSeconds);
  const latestContest = ratingData.history?.at(-1) || null;

  const kpis = [
    {
      key: 'rating',
      tone: '1',
      name: t('dashboard.rating'),
      value: currentRating,
      suffix: '',
      icon: LuAward,
      resource: rating,
      meta: [
        tierInfo.current.name,
        `Peak ${number.format(maxRating)}`
      ],
      progress: rating.status === 'ready' && tierInfo.next ? {
        percent: tierInfo.percent,
        label: `${number.format(tierInfo.remaining)} pts to ${tierInfo.next.name}`
      } : null
    },
    {
      key: 'problems',
      tone: '2',
      name: t('dashboard.problems_solved'),
      value: solved,
      suffix: '',
      icon: LuCircleCheck,
      resource: practiceStats,
      meta: [
        overall.totalAttempts
          ? `${number.format(accuracy)}% accuracy`
          : 'No practice sessions yet',
        `${number.format(overall.attemptedQuestions || 0)} attempted`
      ]
    },
    {
      key: 'points',
      tone: '3',
      name: t('dashboard.points'),
      value: ratingData.contestPoints || 0,
      suffix: '',
      icon: LuTrophy,
      resource: rating,
      meta: [
        `${number.format(contestsPlayed)} ${contestsPlayed === 1 ? 'contest' : 'contests'} played`,
        latestContest ? `Last rank #${number.format(latestContest.rank)}` : 'Unrated'
      ]
    },
    {
      key: 'streak',
      tone: '4',
      name: t('dashboard.streak'),
      value: activitySummary.currentStreak,
      suffix: 'd',
      icon: LuFlame,
      resource: activity,
      meta: [
        `Best ${number.format(progressStats?.maxStreakAllTime || 0)}d`,
        studyDuration
          ? `${studyDuration} logged`
          : `${number.format(progressStats?.solvedLastMonth || 0)} solved in 30d`
      ]
    }
  ];

  const identityParts = [
    user.collegeName || 'College not set',
    user.hscBatch ? `HSC ${user.hscBatch}` : 'HSC batch not set'
  ];

  return (
    <section className="study-record__overview">
      <header className="study-record__masthead">
        <div className="study-record__masthead-main">
          <h1 id="dashboard-heading" tabIndex={-1}>{t('dashboard.study_progress')}</h1>
          <div className="study-record__profile" lang="en">
            <div className="study-record__avatar" aria-hidden="true">
              {user.avatar ? (
                <img src={user.avatar} alt="" width={44} height={44} />
              ) : (
                getInitials(user.name)
              )}
            </div>
            <div className="study-record__profile-copy">
              <div className="study-record__profile-name-row">
                <strong>{user.name}</strong>
                {rating.status === 'ready' && (
                  <span className="study-record__tier-pill" data-tone={tierInfo.current.tone}>
                    <span className="study-record__tier-dot" aria-hidden="true" />
                    {tierInfo.current.name}
                  </span>
                )}
              </div>
              <p>{identityParts.join(' · ')}</p>
            </div>
          </div>
        </div>

        <nav className="study-record__actions" aria-label="Quick study actions">
          <Link to="/mock-test" className="study-record__cta study-record__cta--primary">
            <LuClipboardCheck size={17} aria-hidden="true" />
            <span>{t('dashboard.cta.mock_test')}</span>
          </Link>
          <Link to="/contests" className="study-record__cta study-record__cta--secondary">
            <LuTrophy size={17} aria-hidden="true" />
            <span>{t('dashboard.cta.contests')}</span>
          </Link>
        </nav>
      </header>

      <dl className="study-record__kpi-grid">
        {kpis.map(({ key, tone, name, value, suffix, icon: Icon, meta, resource, progress }) => (
          <div
            className={`study-record__kpi study-record__kpi--tone-${tone}`}
            key={key}
            data-ns-kpi=""
            data-lift=""
          >
            <div className="study-record__kpi-head">
              <dt tabIndex={-1}>{name}</dt>
              <span className="study-record__kpi-icon" aria-hidden="true">
                <Icon size={18} />
              </span>
            </div>
            <dd>
              {resource.status === 'ready' ? (
                <>
                  <AnimatedNumber value={value} suffix={suffix} />
                  <div className="study-record__kpi-meta" lang="en">
                    {meta.map((detail) => (
                      <span key={detail}>{detail}</span>
                    ))}
                  </div>
                  {progress && (
                    <div className="study-record__kpi-progress" lang="en">
                      <div className="study-record__kpi-track" aria-hidden="true">
                        <span style={{ inlineSize: `${progress.percent}%` }} />
                      </div>
                      <span>{progress.label}</span>
                    </div>
                  )}
                </>
              ) : (
                <ProgressStatus resource={resource} label={name} compact />
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
});

function ContestRatingChart({ history }) {
  const { t } = useLanguage();
  const selectId = useId();
  const gradientId = useId();
  const linePathRef = useRef(null);
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [hoveredIndex, setHoveredIndex] = useState(null);

  const { points, ticks, linePath, areaPath } = useMemo(() => {
    const ratings = history.map((contest) => normalizeRating(contest.newRating));
    const low = Math.max(0, Math.floor((Math.min(...ratings) - 50) / 100) * 100);
    const interval = Math.max(100, Math.ceil((Math.max(...ratings) + 50 - low) / 400) * 100);
    const high = low + interval * 4;
    const mapped = history.map((contest, index) => ({
      ...contest,
      index,
      newRating: ratings[index],
      x: history.length === 1 ? 50 : (index / (history.length - 1)) * 100,
      y: ((high - ratings[index]) / (high - low)) * 100
    }));

    let line = '';
    let area = '';
    if (mapped.length > 1) {
      line = mapped
        .map((point, idx) => `${idx === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`)
        .join(' ');
      const first = mapped[0];
      const last = mapped[mapped.length - 1];
      area = `${line} L ${last.x.toFixed(2)} 100 L ${first.x.toFixed(2)} 100 Z`;
    }

    return {
      points: mapped,
      ticks: Array.from({ length: 5 }, (_, index) => high - index * interval),
      linePath: line,
      areaPath: area
    };
  }, [history]);

  useLayoutEffect(() => {
    if (!linePathRef.current || points.length <= 1) return undefined;
    return animateSvgStroke(linePathRef.current, { duration: 920, delay: 90 });
  }, [linePath, points.length]);

  const lastIndex = points.length - 1;
  const selected = points[selectedIndex] ? selectedIndex : lastIndex;
  const activeIndex = points[hoveredIndex] ? hoveredIndex : selected;
  const active = points[activeIndex];
  const axisPoints = lastIndex < 2
    ? points
    : [points[0], points[Math.round(lastIndex / 2)], points[lastIndex]];

  const recentContests = useMemo(() => points.slice(-4).reverse(), [points]);

  function closestContest(event) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (!width) return lastIndex;
    return Math.min(lastIndex, Math.max(0, Math.round(((event.clientX - left) / width) * lastIndex)));
  }

  return (
    <>
      <figure className="study-record__chart" lang="en">
        <figcaption className="study-record__sr-only">
          Contest rating trend across {points.length} {points.length === 1 ? 'contest' : 'contests'}, from {number.format(points[0].newRating)} on {formatContestDate(points[0].date, fullDate)} to {number.format(points[lastIndex].newRating)} on {formatContestDate(points[lastIndex].date, fullDate)}.
        </figcaption>
        <div
          className="study-record__plot"
          aria-hidden="true"
          onPointerMove={(event) => {
            if (event.pointerType !== 'touch') setHoveredIndex(closestContest(event));
          }}
          onPointerLeave={() => setHoveredIndex(null)}
          onClick={(event) => setSelectedIndex(closestContest(event))}
        >
          {ticks.map((tick, index) => (
            <div key={tick} className="study-record__chart-rule" style={{ insetBlockStart: `${index * 25}%` }}>
              <span>{number.format(tick)}</span>
            </div>
          ))}
          <span
            className="study-record__chart-crosshair"
            style={{ left: `${active.x}%` }}
          />
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--ns-accent, #c97d4b)" stopOpacity="0.24" />
                <stop offset="100%" stopColor="var(--ns-accent, #c97d4b)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {areaPath && <path className="study-record__chart-area" d={areaPath} fill={`url(#${gradientId})`} />}
            {linePath && <path ref={linePathRef} className="study-record__chart-line" d={linePath} />}
          </svg>
          {points.map(({ x, y }, index) => (
            <span
              key={index}
              className="study-record__chart-point"
              data-active={index === activeIndex}
              style={{ left: `${x}%`, top: `${y}%` }}
            />
          ))}
        </div>
        <div className="study-record__chart-dates" aria-hidden="true">
          {axisPoints.map(({ date, x }) => (
            <time key={`${date}-${x}`} dateTime={date} style={{ left: `${x}%` }}>
              {formatContestDate(date)}
            </time>
          ))}
        </div>
      </figure>

      <div className="study-record__inspector">
        <label htmlFor={selectId}>{t('dashboard.inspect_contest')}</label>
        <select
          id={selectId}
          value={selected}
          aria-describedby={`${selectId}-detail`}
          lang="en"
          onChange={(event) => {
            setHoveredIndex(null);
            setSelectedIndex(Number(event.target.value));
          }}
        >
          {points.map((point, index) => (
            <option key={`${point.date}-${index}`} value={index}>
              {formatContestDate(point.date)} · {point.contestName}
            </option>
          ))}
        </select>
        <div id={`${selectId}-detail`} className="study-record__inspection" lang="en">
          <div className="study-record__inspection-top">
            <strong>{active.contestName}</strong>
            <span className="study-record__delta" data-sign={Math.sign(active.delta || 0)}>
              {signedNumber.format(active.delta || 0)}
            </span>
          </div>
          <span>
            {formatContestDate(active.date, fullDate)} · {getTierProgress(active.newRating).current.name} {number.format(active.newRating)}
            {' · '}Rank {number.format(active.rank)}/{number.format(active.participants)}
          </span>
        </div>
      </div>

      <div className="study-record__subblock">
        <h3 className="study-record__sublabel">{t('dashboard.recent_contests')}</h3>
        <ul className="study-record__contest-list" lang="en" role="list" aria-label="Recent contests">
          {recentContests.map((contest) => {
            const isSelected = contest.index === selected;
            const sign = Math.sign(contest.delta || 0);
            return (
              <li key={`${contest.date}-${contest.index}`}>
                <button
                  type="button"
                  className="study-record__contest-btn"
                  aria-pressed={isSelected}
                  onClick={() => {
                    setHoveredIndex(null);
                    setSelectedIndex(contest.index);
                  }}
                >
                  <span className="study-record__contest-copy">
                    <strong>{contest.contestName}</strong>
                    <span>
                      {formatContestDate(contest.date)} · Rank #{number.format(contest.rank)}/{number.format(contest.participants)}
                      {' · '}{number.format(contest.newRating)}
                    </span>
                  </span>
                  <span className="study-record__delta" data-sign={sign}>
                    {sign > 0 ? <LuTrendingUp size={13} aria-hidden="true" /> : sign < 0 ? <LuTrendingDown size={13} aria-hidden="true" /> : <LuMinus size={13} aria-hidden="true" />}
                    {signedNumber.format(contest.delta || 0)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </>
  );
}

export const ContestRatingSection = memo(function ContestRatingSection({ rating }) {
  const { t } = useLanguage();
  const ratingData = rating.data || {};
  const history = ratingData.history || [];
  const last = history.at(-1);
  const currentRating = normalizeRating(ratingData.current);
  const tierInfo = getTierProgress(currentRating);

  return (
    <section className="study-record__panel study-record__panel--rating" data-ns-card="">
      <header className="study-record__section-heading">
        <div>
          <h2 tabIndex={-1}>{t('dashboard.rating_history')}</h2>
          <p>{t('dashboard.rating_description')}</p>
        </div>
        {last ? (
          <div className="study-record__rating-summary" lang="en">
            <span className="study-record__delta study-record__delta--lg" data-sign={Math.sign(last.delta || 0)}>
              {Math.sign(last.delta || 0) > 0 ? <LuTrendingUp size={14} aria-hidden="true" /> : Math.sign(last.delta || 0) < 0 ? <LuTrendingDown size={14} aria-hidden="true" /> : <LuMinus size={14} aria-hidden="true" />}
              {signedNumber.format(last.delta || 0)} latest
            </span>
            {tierInfo.next ? (
              <span className="study-record__next-tier">
                {number.format(tierInfo.remaining)} pts to {tierInfo.next.name}
              </span>
            ) : (
              <span className="study-record__next-tier">Top tier achieved</span>
            )}
          </div>
        ) : null}
      </header>

      {rating.status !== 'ready' ? (
        <ProgressStatus resource={rating} label={t('dashboard.rating_history')} />
      ) : last ? (
        <ContestRatingChart history={history} />
      ) : (
        <div className="study-record__empty-card">
          <div className="study-record__empty-icon" aria-hidden="true">
            <LuTrophy size={22} />
          </div>
          <div className="study-record__empty-copy">
            <p>{t('dashboard.rating_empty')}</p>
            <Link to="/contests" className="study-record__inline-link">
              <span>{t('dashboard.cta.contests')}</span>
              <LuArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      )}
    </section>
  );
});

export const PracticeFocusSection = memo(function PracticeFocusSection({ practiceStats }) {
  const { t } = useLanguage();
  const subjects = useMemo(() => {
    const raw = practiceStats.data?.bySubject || [];
    return raw.slice(0, 5).map((entry) => {
      const pct = Math.max(0, Math.min(100, Math.round((Number(entry.accuracy) || 0) * 100)));
      return {
        name: entry._id,
        correct: entry.correct || 0,
        attempted: entry.attempted || entry.attempts || 0,
        percent: pct,
        band: getAccuracyTone(pct)
      };
    });
  }, [practiceStats.data?.bySubject]);

  const recentAttempts = useMemo(
    () => (practiceStats.data?.recent || []).slice(0, 3),
    [practiceStats.data?.recent]
  );

  const hasPracticeData = subjects.length > 0 || recentAttempts.length > 0;

  return (
    <section className="study-record__panel study-record__panel--focus" data-ns-card="">
      <header className="study-record__section-heading">
        <div>
          <h2 tabIndex={-1}>{t('dashboard.subject_focus')}</h2>
          <p>{t('dashboard.subject_focus_desc')}</p>
        </div>
        <Link to="/practice-history" className="study-record__header-link">
          <span>{t('dashboard.cta.history')}</span>
          <LuArrowRight size={15} aria-hidden="true" />
        </Link>
      </header>

      {practiceStats.status !== 'ready' ? (
        <ProgressStatus resource={practiceStats} label={t('dashboard.subject_focus')} />
      ) : !hasPracticeData ? (
        <div className="study-record__empty-card study-record__empty-card--stacked">
          <div className="study-record__empty-icon" aria-hidden="true">
            <LuTarget size={22} />
          </div>
          <div className="study-record__empty-copy">
            <p>{t('dashboard.practice_empty')}</p>
            <div className="study-record__empty-actions">
              <Link to="/qbank" className="study-record__inline-link">
                <LuBookOpen size={15} aria-hidden="true" />
                <span>{t('dashboard.cta.qbank')}</span>
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <div className="study-record__focus-body">
          {subjects.length > 0 && (
            <ul className="study-record__subject-list" lang="en" role="list" aria-label="Subject accuracy">
              {subjects.map((subject) => (
                <li key={subject.name} className="study-record__subject-item">
                  <div className="study-record__subject-top">
                    <span className="study-record__subject-name">{subject.name}</span>
                    <span className="study-record__subject-score">
                      <strong>{subject.percent}%</strong>
                      <span className="study-record__band-dot" data-tone={subject.band.tone} aria-hidden="true" />
                      <span className="study-record__subject-band">{subject.band.label}</span>
                    </span>
                  </div>
                  <div className="study-record__subject-track" aria-hidden="true">
                    <span
                      className="study-record__subject-fill"
                      data-tone={subject.band.tone}
                      style={{ inlineSize: `${subject.percent}%` }}
                    />
                  </div>
                  <span className="study-record__subject-meta">
                    {number.format(subject.correct)}/{number.format(subject.attempted)} correct
                  </span>
                </li>
              ))}
            </ul>
          )}

          {recentAttempts.length > 0 && (
            <div className="study-record__subblock">
              <h3 className="study-record__sublabel">{t('dashboard.recent_sessions')}</h3>
              <ul className="study-record__recent-list" lang="en" role="list" aria-label="Recent practice sessions">
                {recentAttempts.map((attempt, index) => {
                  const pct = Math.max(0, Math.min(100, Math.round(Number(attempt.marks?.percentage) || 0)));
                  const band = getAccuracyTone(pct);
                  return (
                    <li key={attempt._id || `${attempt.createdAt}-${index}`} className="study-record__recent-item">
                      <div className="study-record__recent-copy">
                        <strong>{attempt.title || MODE_LABELS[attempt.mode] || 'Practice session'}</strong>
                        <span>
                          {MODE_LABELS[attempt.mode] || 'Practice'} · {formatContestDate(attempt.createdAt)}
                        </span>
                      </div>
                      <span className="study-record__score-pill" data-tone={band.tone}>
                        {pct}%
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
});

function PracticeCalendar({ weeks, monthLabels }) {
  const { t } = useLanguage();
  const dateId = useId();
  const scrollRef = useRef(null);
  const [selectedDate, setSelectedDate] = useState(null);
  const [hoveredDay, setHoveredDay] = useState(null);
  const days = useMemo(() => weeks.flat().filter(Boolean), [weeks]);
  const latest = days.at(-1);
  const date = selectedDate ?? latest?.date ?? '';
  const activeDay = hoveredDay || days.find((day) => day.date === date);
  const omitFirstLabel = monthLabels.slice(1, 3).some(Boolean);

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    if (scroller) scroller.scrollLeft = scroller.scrollWidth;
  }, []);

  if (!days.length || !latest) return null;

  return (
    <>
      <div
        className="study-record__calendar-scroll"
        ref={scrollRef}
        role="img"
        lang="en"
        aria-label="Daily practice calendar"
        aria-description="Use the date field below to read individual counts."
        onPointerLeave={() => setHoveredDay(null)}
      >
        <div className="study-record__calendar">
          {monthLabels.map((label, weekIndex) => label && (weekIndex || !omitFirstLabel) ? (
            <span
              key={weekIndex}
              className="study-record__month"
              style={{ gridColumn: weekIndex + 2, gridRow: 1 }}
            >
              {label}
            </span>
          ) : null)}
          {WEEKDAY_LABELS.map(([label, dayIndex]) => (
            <span key={label} className="study-record__weekday" style={{ gridColumn: 1, gridRow: dayIndex + 2 }}>
              {label}
            </span>
          ))}
          {weeks.map((week, weekIndex) => week.map((day, dayIndex) => day ? (
            <span
              key={day.date}
              className="study-record__day"
              data-level={getHeatLevel(day.solved)}
              data-selected={day.date === date}
              style={{ gridColumn: weekIndex + 2, gridRow: dayIndex + 2 }}
              onPointerMove={(event) => {
                if (event.pointerType !== 'touch') setHoveredDay(day);
              }}
              onClick={() => {
                setHoveredDay(null);
                setSelectedDate(day.date);
              }}
            />
          ) : null))}
        </div>
      </div>

      <div className="study-record__calendar-key" lang="en">
        <span className="study-record__scroll-hint">Scroll horizontally for earlier weeks</span>
        <div className="study-record__legend" role="img" aria-label="Calendar scale: fewer to more problems solved">
          <span>Fewer</span>
          {HEAT_LEVELS.map((level) => (
            <span key={level} className="study-record__day" data-level={level} aria-hidden="true" />
          ))}
          <span>More</span>
        </div>
      </div>

      <div className="study-record__inspector">
        <label htmlFor={dateId}>{t('dashboard.inspect_day')}</label>
        <input
          id={dateId}
          type="date"
          value={date}
          min={days[0].date}
          max={latest.date}
          aria-describedby={`${dateId}-detail`}
          onChange={(event) => {
            setHoveredDay(null);
            setSelectedDate(event.target.value);
          }}
        />
        <div id={`${dateId}-detail`} className="study-record__inspection" lang="en">
          {activeDay ? (
            <>
              <div className="study-record__inspection-top">
                <strong>
                  {number.format(activeDay.solved)} {activeDay.solved === 1 ? 'problem' : 'problems'} solved
                </strong>
                <span
                  className="study-record__heat-swatch"
                  data-level={getHeatLevel(activeDay.solved)}
                  aria-hidden="true"
                />
              </div>
              <span>{calendarDate.format(new Date(activeDay.date))}</span>
            </>
          ) : (
            <span>Choose a date within the last year</span>
          )}
        </div>
      </div>
    </>
  );
}

export const DailyProgressSection = memo(function DailyProgressSection({ analytics, activity }) {
  const { t } = useLanguage();
  const captionId = useId();
  const { weeks, monthLabels, stats } = analytics || {};
  const activitySummary = useMemo(() => computeActivitySummary(weeks), [weeks]);
  const totals = stats ? [
    ['Past 30 days', stats.solvedLastMonth, stats.maxStreakLastMonth],
    ['Past year', stats.solvedLastYear, stats.maxStreakLastYear],
    ['All time', stats.solvedAllTime, stats.maxStreakAllTime]
  ] : [];

  return (
    <section className="study-record__panel study-record__panel--daily" data-ns-card="">
      <header className="study-record__section-heading">
        <div>
          <h2 tabIndex={-1}>{t('dashboard.daily_practice')}</h2>
          <p>{t('dashboard.daily_description')}</p>
        </div>
        {stats ? (
          <div className="study-record__daily-chips" lang="en">
            <span className="study-record__stat-chip">
              <strong>{number.format(stats.solvedLastYear)}</strong> solved this year
            </span>
            <span className="study-record__stat-chip">
              <strong>{number.format(activitySummary.activeDaysLastYear)}</strong> active {activitySummary.activeDaysLastYear === 1 ? 'day' : 'days'}
            </span>
          </div>
        ) : null}
      </header>

      {analytics ? (
        <>
          <PracticeCalendar weeks={weeks} monthLabels={monthLabels} />
          <div
            className="study-record__table-wrap"
            tabIndex={0}
            role="region"
            aria-labelledby={captionId}
          >
            <table className="study-record__totals" lang="en">
              <caption id={captionId}>Practice record</caption>
              <thead>
                <tr>
                  <th scope="col">Period</th>
                  <th scope="col">Solved</th>
                  <th scope="col">Longest streak</th>
                </tr>
              </thead>
              <tbody>
                {totals.map(([period, solved, streak]) => (
                  <tr key={period}>
                    <th scope="row">{period}</th>
                    <td>{number.format(solved)}</td>
                    <td>{number.format(streak)} {streak === 1 ? 'day' : 'days'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <ProgressStatus resource={activity} label={t('dashboard.daily_practice')} />
      )}
    </section>
  );
});
