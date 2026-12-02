import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { LuAward, LuTrophy, LuCircleCheck } from 'react-icons/lu';
import { getHeatLevel } from '../../utils/dashboardAnalytics';
import { animateCounter, animateSvgStroke } from '../../utils/studentMotion';

const RATING_TIERS = [
  { name: 'Newbie', min: 0, color: '#8f897f' },
  { name: 'Pupil', min: 1200, color: '#2b8a57' },
  { name: 'Specialist', min: 1400, color: '#8a6b3e' },
  { name: 'Expert', min: 1600, color: '#c97d4b' },
  { name: 'Candidate Master', min: 1900, color: '#9c4c6e' },
  { name: 'Master', min: 2100, color: '#d4742c' },
  { name: 'International Master', min: 2300, color: '#c8563a' },
  { name: 'Grandmaster', min: 2400, color: '#b3302a' }
];

const WEEKDAY_LABELS = [['Mon', 1], ['Wed', 3], ['Fri', 5]];
const HEAT_LEVELS = [0, 1, 2, 3, 4];

function getInitials(name) {
  return (name || 'Student')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('') || 'S';
}

function getRatingTier(rating) {
  let tier = RATING_TIERS[0];
  for (const candidate of RATING_TIERS) {
    if (rating >= candidate.min) tier = candidate;
  }
  return tier;
}

function normalizeRating(value, fallback = 0) {
  return Number.isFinite(Number(value)) ? Number(value) : fallback;
}

/**
 * Catmull-Rom cubic Bezier spline generator adapted from Nousa charts-BmC5Qngy.js.
 * Produces smooth area + stroke paths without overshooting flat segments.
 */
function buildSmoothSpline(points, bottomY) {
  if (!points.length) return { line: '', area: '' };
  if (points.length === 1) {
    const p = points[0];
    return {
      line: `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
      area: ''
    };
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;

    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;

    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  const first = points[0];
  const last = points[points.length - 1];
  const area = `${d} L ${last.x.toFixed(1)} ${bottomY.toFixed(1)} L ${first.x.toFixed(1)} ${bottomY.toFixed(1)} Z`;
  return { line: d, area };
}

/** Smooth tabular number counter (Nousa `il` / `mo` pattern). */
function AnimatedMetric({ value, delay = 0 }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    return animateCounter(ref.current, value, (v) => String(Math.round(v)), {
      duration: 820,
      delay
    });
  }, [value, delay]);
  return <strong ref={ref} className="ns-num">{value}</strong>;
}

export const StudentProfileSection = memo(function StudentProfileSection({
  user,
  practiceStats,
  ratingData,
  progressStats
}) {
  const overall = practiceStats?.overall || {};
  const currentRating = normalizeRating(ratingData.current);
  const maxRating = normalizeRating(ratingData.max, currentRating);
  const currentTier = getRatingTier(currentRating);
  const overallAccuracy = Math.round((overall.accuracy || 0) * 100);
  const solvedTotal = typeof overall.correctQuestions === 'number'
    ? overall.correctQuestions
    : progressStats.solvedAllTime;
  const attemptedTotal = overall.attemptedQuestions || 0;
  const sessionCount = overall.totalAttempts || 0;

  const metricCards = [
    {
      name: 'Rating',
      subtitle: currentTier.name,
      primaryLabel: 'Current',
      primaryValue: currentRating,
      secondaryLabel: 'Max',
      secondaryValue: maxRating,
      accent: currentTier.color,
      tileTone: 'ns-kpi--1',
      icon: <LuAward size={16} aria-hidden="true" />
    },
    {
      name: 'Contest points',
      subtitle: (ratingData.contestsPlayed || 0) > 0 ? `${ratingData.contestsPlayed} contests` : 'No contests yet',
      primaryLabel: 'Points',
      primaryValue: ratingData.contestPoints || 0,
      secondaryLabel: 'Played',
      secondaryValue: ratingData.contestsPlayed || 0,
      accent: '#b4820f',
      tileTone: 'ns-kpi--3',
      icon: <LuTrophy size={16} aria-hidden="true" />
    },
    {
      name: 'Problems solved',
      subtitle: sessionCount ? `${overallAccuracy}% accuracy` : 'Start practicing',
      primaryLabel: 'Solved',
      primaryValue: solvedTotal,
      secondaryLabel: 'Attempted',
      secondaryValue: attemptedTotal,
      accent: '#1b7044',
      tileTone: 'ns-kpi--4',
      icon: <LuCircleCheck size={16} aria-hidden="true" />
    }
  ];

  return (
    <section className="dashboard-panel student-profile-section" data-ns-card="">
      <div className="student-profile-card">
        <div className="student-profile-card__main">
          <div className="student-profile-avatar" aria-label={`${user.name} profile picture`}>
            {user.avatar ? <img src={user.avatar} alt={user.name} /> : <span>{getInitials(user.name)}</span>}
            <span className="student-profile-avatar__dot" aria-hidden="true" />
          </div>
          <div className="student-profile-copy">
            <span className="student-profile-kicker">Student profile</span>
            <h3>{user.name}</h3>
            <p>{user.collegeName || 'College name not added yet'}</p>
            <div className="student-profile-meta">
              <span>{user.hscBatch ? `HSC ${user.hscBatch}` : 'HSC batch not set'}</span>
              <span>{user.email || 'Student account'}</span>
            </div>
          </div>
        </div>

        <div className="student-rating-cards">
          {metricCards.map((card, index) => (
            <article
              key={card.name}
              className={`student-rating-card ${card.tileTone}`}
              style={{ '--rating-accent': card.accent }}
              data-ns-kpi=""
              data-lift=""
            >
              <div className="student-rating-card__top">
                <span className="student-rating-card__title">
                  {card.icon}
                  <strong>{card.name}</strong>
                </span>
                <span className="student-rating-card__badge">{card.subtitle}</span>
              </div>
              <div className="student-rating-card__values">
                <div>
                  <span>{card.primaryLabel}</span>
                  <AnimatedMetric value={card.primaryValue} delay={index * 60} />
                </div>
                <div>
                  <span>{card.secondaryLabel}</span>
                  <AnimatedMetric value={card.secondaryValue} delay={index * 60 + 80} />
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
});

export const ContestRatingSection = memo(function ContestRatingSection({ ratingData }) {
  const linePathRef = useRef(null);
  const [hoveredIdx, setHoveredIdx] = useState(null);

  const model = useMemo(() => {
    const ratingHistory = ratingData.history || [];
    const currentRating = normalizeRating(ratingData.current);
    const maxRating = normalizeRating(ratingData.max, currentRating);
    const currentTier = getRatingTier(currentRating);
    const plot = { left: 60, right: 984, top: 20, bottom: 314 };
    const ratingValues = ratingHistory.map((point) => point.newRating);
    const dataMin = ratingValues.length ? Math.min(...ratingValues) : 0;
    const dataMax = ratingValues.length ? Math.max(...ratingValues) : 400;
    const yMin = Math.max(0, Math.floor((dataMin - 90) / 100) * 100);
    let yMax = Math.ceil((dataMax + 90) / 100) * 100;
    if (yMax - yMin < 400) yMax = yMin + 400;
    const xOf = (index) => (ratingHistory.length <= 1
      ? (plot.left + plot.right) / 2
      : plot.left + (index / (ratingHistory.length - 1)) * (plot.right - plot.left));
    const yOf = (rating) => plot.bottom - ((rating - yMin) / (yMax - yMin)) * (plot.bottom - plot.top);
    const chartPoints = ratingHistory.map((item, index) => ({ ...item, x: xOf(index), y: yOf(item.newRating) }));
    const { line: linePath, area: areaPath } = buildSmoothSpline(chartPoints, plot.bottom);
    const ratingBands = RATING_TIERS.map((tier, index) => {
      const next = RATING_TIERS[index + 1];
      const low = Math.max(tier.min, yMin);
      const high = Math.min(next ? next.min : yMax, yMax);
      if (high <= low) return null;
      return { color: tier.color, yTop: yOf(high), yBottom: yOf(low) };
    }).filter(Boolean);

    return {
      ratingHistory,
      hasRatingHistory: ratingHistory.length > 0,
      currentRating,
      maxRating,
      currentTier,
      lastDelta: ratingHistory.length ? ratingHistory.at(-1).delta : 0,
      plot,
      yOf,
      chartPoints,
      linePath,
      areaPath,
      ratingBands,
      yTicks: RATING_TIERS.map((tier) => tier.min).filter((value) => value > yMin && value < yMax),
      labelEvery: Math.max(1, Math.ceil(ratingHistory.length / 6))
    };
  }, [ratingData]);

  useEffect(() => {
    if (!model.hasRatingHistory) return undefined;
    return animateSvgStroke(linePathRef.current, { duration: 1050, delay: 140 });
  }, [model.hasRatingHistory, model.linePath]);

  const shortDate = (value) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const hoveredPoint = hoveredIdx !== null ? model.chartPoints[hoveredIdx] : null;
  const hoveredTier = hoveredPoint ? getRatingTier(hoveredPoint.newRating) : null;

  const handleChartPointerMove = (event) => {
    if (!model.chartPoints.length) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const svgX = ((event.clientX - rect.left) / rect.width) * 1000;
    let nearest = 0;
    let minDist = Infinity;
    for (let i = 0; i < model.chartPoints.length; i += 1) {
      const dist = Math.abs(model.chartPoints[i].x - svgX);
      if (dist < minDist) {
        minDist = dist;
        nearest = i;
      }
    }
    setHoveredIdx(nearest);
  };

  return (
    <section className="dashboard-panel student-rating-graph-section" data-ns-card="">
      <div className="dashboard-panel__header student-section-header">
        <div>
          <h3>Contest rating</h3>
          <p>Your rating changes only when you participate in a contest.</p>
        </div>
        <div className="student-graph-summary">
          <span className="cf-rank-pill" style={{ '--rank-color': model.currentTier.color }}>
            {model.currentTier.name} {model.currentRating}
          </span>
          <span className="dashboard-stat-pill">Max {model.maxRating}</span>
          {model.hasRatingHistory ? (
            <span className={`student-rating-change ${model.lastDelta >= 0 ? 'student-rating-change--up' : 'student-rating-change--down'}`}>
              {model.lastDelta >= 0 ? '+' : ''}{model.lastDelta}
            </span>
          ) : null}
        </div>
      </div>

      {model.hasRatingHistory ? (
        <>
          <div
            className="cf-rating-chart"
            role="img"
            aria-label="Student rating progression chart"
            onPointerMove={handleChartPointerMove}
            onPointerLeave={() => setHoveredIdx(null)}
          >
            <svg viewBox="0 0 1000 344">
              <defs>
                <linearGradient id="nsRatingAreaFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--ns-accent-bright, #e29b6a)" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="var(--ns-accent-bright, #e29b6a)" stopOpacity="0" />
                </linearGradient>
              </defs>

              {model.ratingBands.map((band, index) => (
                <rect
                  key={`band-${index}`}
                  x={model.plot.left}
                  y={band.yTop}
                  width={model.plot.right - model.plot.left}
                  height={band.yBottom - band.yTop}
                  fill={band.color}
                  opacity="0.065"
                  pointerEvents="none"
                />
              ))}

              {model.yTicks.map((rating) => {
                const y = model.yOf(rating);
                return (
                  <g key={`tick-${rating}`} pointerEvents="none">
                    <line x1={model.plot.left} x2={model.plot.right} y1={y} y2={y} className="cf-chart-gridline" />
                    <text x={model.plot.left - 10} y={y + 4} textAnchor="end" className="cf-chart-axis-text">{rating}</text>
                  </g>
                );
              })}

              <line x1={model.plot.left} x2={model.plot.right} y1={model.plot.bottom} y2={model.plot.bottom} className="cf-chart-axis-line" pointerEvents="none" />

              {model.areaPath ? (
                <path d={model.areaPath} fill="url(#nsRatingAreaFill)" className="cf-rating-area" pointerEvents="none" />
              ) : null}

              <path
                ref={linePathRef}
                d={model.linePath}
                fill="none"
                className="cf-rating-line"
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />

              {hoveredPoint ? (
                <line
                  x1={hoveredPoint.x}
                  x2={hoveredPoint.x}
                  y1={model.plot.top}
                  y2={model.plot.bottom}
                  className="ns-area-cursor"
                />
              ) : null}

              {model.chartPoints.map((point, index) => {
                const tier = getRatingTier(point.newRating);
                const showLabel = index % model.labelEvery === 0 || index === model.chartPoints.length - 1;
                const isActive = hoveredIdx === index;
                return (
                  <g
                    key={`pt-${index}`}
                    className={`cf-rating-point ${isActive ? 'is-active' : ''}`}
                    onMouseEnter={() => setHoveredIdx(index)}
                  >
                    <title>{`${point.contestName} · Rank ${point.rank}/${point.participants} · ${point.newRating} (${tier.name}) · ${shortDate(point.date)}`}</title>
                    <circle cx={point.x} cy={point.y} r="14" fill="transparent" />
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r={isActive ? '5.5' : '3.8'}
                      fill={isActive ? 'var(--ns-card, #fcfbf8)' : tier.color}
                      stroke={isActive ? 'var(--ns-data, #c97d4b)' : 'var(--ns-card, #fcfbf8)'}
                      strokeWidth={isActive ? '2.4' : '1.6'}
                    />
                    {showLabel ? (
                      <text x={point.x} y="336" textAnchor="middle" className="cf-chart-axis-text cf-chart-date-text">
                        {shortDate(point.date)}
                      </text>
                    ) : null}
                  </g>
                );
              })}
            </svg>

            {hoveredPoint && hoveredTier ? (
              <div
                className={`ns-charttip ${hoveredPoint.y < 118 ? 'ns-charttip--below' : ''}`}
                style={{
                  left: `${Math.min(82, Math.max(18, (hoveredPoint.x / 1000) * 100))}%`,
                  top: hoveredPoint.y < 118
                    ? `${Math.min(82, (hoveredPoint.y / 344) * 100 + 8)}%`
                    : `${Math.max(14, (hoveredPoint.y / 344) * 100 - 8)}%`
                }}
              >
                <b>{hoveredPoint.contestName}</b>
                <span>
                  {hoveredTier.name} {hoveredPoint.newRating} · Rank #{hoveredPoint.rank}/{hoveredPoint.participants} · {shortDate(hoveredPoint.date)}
                </span>
              </div>
            ) : null}
          </div>

          <div className="student-contest-trend-list">
            {model.ratingHistory.slice(-4).map((item, index) => {
              const tier = getRatingTier(item.newRating);
              return (
                <div key={`${item.date}-${index}`} className="student-contest-trend-item" data-lift="">
                  <div>
                    <strong>{item.contestName}</strong>
                    <span>{shortDate(item.date)} · Rank #{item.rank}/{item.participants} · <em style={{ color: tier.color, fontStyle: 'normal', fontWeight: 600 }}>{tier.name} {item.newRating}</em></span>
                  </div>
                  <span className={item.delta >= 0 ? 'trend-up' : 'trend-down'}>{item.delta >= 0 ? '+' : ''}{item.delta}</span>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <div className="dashboard-empty">
          You start at 0 as a Newbie. Register for a contest and participate — your rating graph appears here once the contest ends.
        </div>
      )}
    </section>
  );
});

export const DailyProgressSection = memo(function DailyProgressSection({ analytics }) {
  const { weeks, monthLabels, stats } = analytics;
  const [activeCell, setActiveCell] = useState(null);

  const statTiles = [
    { value: stats.solvedAllTime, label: 'solved for all time', tone: 'ns-stat-tile--1' },
    { value: stats.solvedLastYear, label: 'solved for the last year', tone: 'ns-stat-tile--2' },
    { value: stats.solvedLastMonth, label: 'solved for the last month', tone: 'ns-stat-tile--4' },
    { value: stats.maxStreakAllTime, label: 'max. in a row', tone: '' },
    { value: stats.maxStreakLastYear, label: 'in a row for the last year', tone: '' },
    { value: stats.maxStreakLastMonth, label: 'in a row for the last month', tone: '' }
  ];

  return (
    <section className="dashboard-panel student-progress-section" data-ns-card="">
      <div className="dashboard-panel__header student-section-header">
        <div>
          <h3>Daily problem-solving progress</h3>
          <p>Each square is one day. Tap or hover a square to see how many problems you solved that day.</p>
        </div>
        <span className="dashboard-stat-pill">Last 12 months</span>
      </div>

      <div className="student-progress-heatmap-wrap">
        <div
          className="student-progress-heatmap"
          aria-label="Daily solved problem calendar"
          onMouseLeave={() => setActiveCell(null)}
        >
          <div className="student-heatmap-grid">
            {monthLabels.map((label, weekIndex) => label ? (
              <span
                key={`m-${weekIndex}`}
                className="student-heatmap-month"
                style={{ gridColumn: weekIndex + 2, gridRow: 1 }}
              >
                {label}
              </span>
            ) : null)}

            {WEEKDAY_LABELS.map(([label, dayIndex]) => (
              <span
                key={label}
                className="student-heatmap-weekday"
                style={{ gridColumn: 1, gridRow: dayIndex + 2 }}
              >
                {label}
              </span>
            ))}

            {weeks.map((column, weekIndex) => column.map((cell, dayIndex) => cell ? (
              <span
                key={cell.date}
                className={`student-heat-cell student-heat-cell--${getHeatLevel(cell.solved)}`}
                style={{ gridColumn: weekIndex + 2, gridRow: dayIndex + 2 }}
                title={`${cell.solved} problem${cell.solved === 1 ? '' : 's'} solved · ${cell.date}`}
                aria-label={`${cell.date}: ${cell.solved} problems solved`}
                onMouseEnter={() => setActiveCell(cell)}
                onClick={() => setActiveCell(cell)}
              />
            ) : null))}
          </div>
        </div>

        {activeCell ? (
          <div className="ns-heat-readout" aria-live="polite">
            <b>{activeCell.solved} problem{activeCell.solved === 1 ? '' : 's'} solved</b>
            <span>{activeCell.date}</span>
          </div>
        ) : null}
      </div>
      <p className="student-heatmap-mobile-hint">Swipe sideways to view all 12 months.</p>

      <div className="student-heatmap-legend" aria-hidden="true">
        <span>Less</span>
        {HEAT_LEVELS.map((level) => <i key={level} className={`student-heat-cell student-heat-cell--${level}`} />)}
        <span>More</span>
      </div>

      <div className="student-progress-stats student-progress-stats--solve">
        {statTiles.map((item, idx) => (
          <div key={item.label} className={item.tone} data-lift="">
            <AnimatedMetric value={item.value} delay={idx * 45} />
            <span>{item.label}</span>
          </div>
        ))}
      </div>
    </section>
  );
});
