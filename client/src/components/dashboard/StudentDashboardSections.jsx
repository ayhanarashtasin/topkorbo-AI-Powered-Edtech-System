import { memo, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { getHeatLevel } from '../../utils/dashboardAnalytics';
import { useLanguage } from '../../hooks/useLanguage';
import './StudentDashboardSections.css';

const RATING_TIERS = [
  { name: 'Newbie', min: 0 },
  { name: 'Pupil', min: 1200 },
  { name: 'Specialist', min: 1400 },
  { name: 'Expert', min: 1600 },
  { name: 'Candidate Master', min: 1900 },
  { name: 'Master', min: 2100 },
  { name: 'International Master', min: 2300 },
  { name: 'Grandmaster', min: 2400 }
];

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

function getRatingTier(rating) {
  return RATING_TIERS.findLast(({ min }) => rating >= min)?.name || RATING_TIERS[0].name;
}

function normalizeRating(value, fallback = 0) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

function formatContestDate(date, formatter = shortDate) {
  const timestamp = Date.parse(date);
  return Number.isFinite(timestamp) ? formatter.format(timestamp) : 'Date unavailable';
}

function ProgressStatus({ resource }) {
  const { t } = useLanguage();
  return (
    <div className="study-record__status">
      <p role="status">{t(resource.status === 'error' ? 'dashboard.progress_unavailable' : 'dashboard.progress_loading')}</p>
      {resource.status === 'error' && (
        <button type="button" onClick={(event) => {
          event.currentTarget.closest('.study-record__metric, .study-record__panel')
            ?.querySelector('dt, h2')?.focus({ preventScroll: true });
          resource.retry();
        }}>
          {t('common.retry')}
        </button>
      )}
    </div>
  );
}

export const StudentProfileSection = memo(function StudentProfileSection({
  user,
  practiceStats,
  rating,
  progressStats
}) {
  const { t } = useLanguage();
  const overall = practiceStats.data?.overall || {};
  const ratingData = rating.data || {};
  const currentRating = normalizeRating(ratingData.current);
  const maxRating = normalizeRating(ratingData.max, currentRating);
  const solved = typeof overall.correctQuestions === 'number'
    ? overall.correctQuestions
    : progressStats?.solvedAllTime ?? 0;
  const contestsPlayed = ratingData.contestsPlayed || 0;
  const accuracy = Math.round((overall.accuracy || 0) * 100);
  const metrics = [
    {
      key: 'rating',
      name: t('dashboard.rating'),
      value: currentRating,
      resource: rating,
      details: [getRatingTier(currentRating), `Best ${number.format(maxRating)}`]
    },
    {
      key: 'points',
      name: t('dashboard.points'),
      value: ratingData.contestPoints || 0,
      resource: rating,
      details: [`${number.format(contestsPlayed)} ${contestsPlayed === 1 ? 'contest' : 'contests'} played`]
    },
    {
      key: 'problems',
      name: t('dashboard.problems_solved'),
      value: solved,
      resource: practiceStats,
      details: [
        `${number.format(overall.attemptedQuestions || 0)} attempted`,
        overall.totalAttempts ? `${number.format(accuracy)}% accuracy` : 'No practice sessions yet'
      ]
    }
  ];

  return (
    <section className="study-record__overview">
      <header className="study-record__masthead">
        <h1>{t('dashboard.study_progress')}</h1>
        <div className="study-record__profile" lang="en">
          <div className="study-record__avatar" aria-hidden="true">
            {user.avatar ? <img src={user.avatar} alt="" width={40} height={40} /> : getInitials(user.name)}
          </div>
          <div>
            <strong>{user.name}</strong>
            <p>{user.collegeName || 'College not set'} · {user.hscBatch ? `HSC ${user.hscBatch}` : 'HSC batch not set'}</p>
            <p>{user.email || 'Student account'}</p>
          </div>
        </div>
      </header>

      <dl className="study-record__metrics">
        {metrics.map(({ key, name, value, details, resource }) => (
          <div className="study-record__metric" key={key}>
            <dt tabIndex={key === 'problems' ? -1 : undefined}>{name}</dt>
            <dd>
              {resource.status === 'ready' ? (
                <>
                  <strong>{number.format(value)}</strong>
                  {details.map((detail) => <span lang="en" key={detail}>{detail}</span>)}
                </>
              ) : key === 'problems' ? (
                <ProgressStatus resource={resource} />
              ) : (
                <span>{t(resource.status === 'error' ? 'dashboard.progress_unavailable' : 'dashboard.progress_loading')}</span>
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
  const [selectedIndex, setSelectedIndex] = useState(null);
  const [hoveredIndex, setHoveredIndex] = useState(null);
  const { points, ticks } = useMemo(() => {
    const ratings = history.map((contest) => normalizeRating(contest.newRating));
    const low = Math.max(0, Math.floor((Math.min(...ratings) - 50) / 100) * 100);
    const interval = Math.ceil((Math.max(...ratings) + 50 - low) / 400) * 100;
    const high = low + interval * 4;
    return {
      points: history.map((contest, index) => ({
        ...contest,
        newRating: ratings[index],
        x: history.length === 1 ? 50 : (index / (history.length - 1)) * 100,
        y: ((high - ratings[index]) / (high - low)) * 100
      })),
      ticks: Array.from({ length: 5 }, (_, index) => high - index * interval)
    };
  }, [history]);
  const lastIndex = points.length - 1;
  const selected = points[selectedIndex] ? selectedIndex : lastIndex;
  const activeIndex = points[hoveredIndex] ? hoveredIndex : selected;
  const active = points[activeIndex];
  const axisPoints = lastIndex < 2 ? points : [points[0], points[Math.round(lastIndex / 2)], points[lastIndex]];

  function closestContest(event) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    if (!width) return lastIndex;
    return Math.min(lastIndex, Math.max(0, Math.round(((event.clientX - left) / width) * lastIndex)));
  }

  return (
    <>
      <figure className="study-record__chart" lang="en" aria-label="Rating after each contest">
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
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {points.length > 1 && (
              <polyline points={points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')} />
            )}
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
            <time key={x} dateTime={date} style={{ left: `${x}%` }}>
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
            <option key={index} value={index}>{formatContestDate(point.date)} · {point.contestName}</option>
          ))}
        </select>
        <p id={`${selectId}-detail`} className="study-record__inspection" lang="en">
          <strong>{active.contestName}</strong>
          <span>
            {formatContestDate(active.date, fullDate)} · {getRatingTier(active.newRating)} {number.format(active.newRating)}
            {' · '}Rank {number.format(active.rank)}/{number.format(active.participants)}
          </span>
        </p>
      </div>
    </>
  );
}

export const ContestRatingSection = memo(function ContestRatingSection({ rating }) {
  const { t } = useLanguage();
  const ratingData = rating.data || {};
  const history = ratingData.history || [];
  const last = history.at(-1);

  return (
    <section className="study-record__panel">
      <header className="study-record__section-heading">
        <div>
          <h2 tabIndex={-1}>{t('dashboard.rating_history')}</h2>
          <p>{t('dashboard.rating_description')}</p>
        </div>
        {last ? (
          <p className="study-record__latest" lang="en">
            <strong>{number.format(normalizeRating(ratingData.current))}</strong>
            <span>{signedNumber.format(last.delta)} in the latest contest</span>
          </p>
        ) : null}
      </header>

      {rating.status !== 'ready' ? <ProgressStatus resource={rating} /> : last ? (
        <>
          <ContestRatingChart history={history} />
          <ul className="study-record__contest-list" lang="en" role="list" aria-label="Recent contests">
            {history.slice(-4).map((contest, index) => (
              <li key={`${contest.date}-${index}`}>
                <div>
                  <strong>{contest.contestName}</strong>
                  <span>
                    {formatContestDate(contest.date)} · Rank {number.format(contest.rank)}/{number.format(contest.participants)}
                    {' · '}{getRatingTier(contest.newRating)} {number.format(contest.newRating)}
                  </span>
                </div>
                <span className="study-record__delta" data-sign={Math.sign(contest.delta)}>
                  {signedNumber.format(contest.delta)}
                </span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="study-record__empty">{t('dashboard.rating_empty')}</p>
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
  const date = selectedDate ?? latest.date;
  const activeDay = hoveredDay || days.find((day) => day.date === date);
  const omitFirstLabel = monthLabels.slice(1, 3).some(Boolean);

  useLayoutEffect(() => {
    const scroller = scrollRef.current;
    scroller.scrollLeft = scroller.scrollWidth;
  }, []);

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
        <span className="study-record__scroll-hint">Scroll for earlier weeks</span>
        <div className="study-record__legend" role="img" aria-label="Calendar scale: fewer to more problems solved">
          <span>Fewer</span>
          {HEAT_LEVELS.map((level) => <span key={level} className="study-record__day" data-level={level} aria-hidden="true" />)}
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
        <p id={`${dateId}-detail`} className="study-record__inspection" lang="en">
          {activeDay ? (
            <>
              <strong>{number.format(activeDay.solved)} {activeDay.solved === 1 ? 'problem' : 'problems'} solved</strong>
              <span>{calendarDate.format(new Date(activeDay.date))}</span>
            </>
          ) : 'Choose a date within the last year'}
        </p>
      </div>
    </>
  );
}

export const DailyProgressSection = memo(function DailyProgressSection({ analytics, activity }) {
  const { t } = useLanguage();
  const { weeks, monthLabels, stats } = analytics || {};
  const totals = stats ? [
    ['All time', stats.solvedAllTime, stats.maxStreakAllTime],
    ['Past year', stats.solvedLastYear, stats.maxStreakLastYear],
    ['Past 30 days', stats.solvedLastMonth, stats.maxStreakLastMonth]
  ] : [];

  return (
    <section className="study-record__panel">
      <header className="study-record__section-heading">
        <div>
          <h2 tabIndex={-1}>{t('dashboard.daily_practice')}</h2>
          <p>{t('dashboard.daily_description')}</p>
        </div>
      </header>

      {analytics ? (
        <>
          <PracticeCalendar weeks={weeks} monthLabels={monthLabels} />
          <table className="study-record__totals" lang="en">
            <caption>Practice record</caption>
            <thead>
              <tr><th scope="col">Period</th><th scope="col">Solved</th><th scope="col">Longest streak</th></tr>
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
        </>
      ) : <ProgressStatus resource={activity} />}
    </section>
  );
});
