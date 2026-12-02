import { memo, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LuArrowDown,
  LuArrowRight,
  LuAward,
  LuBan,
  LuCalendar,
  LuCheck,
  LuCircleAlert,
  LuCircleCheck,
  LuClipboardCheck,
  LuClock,
  LuRadio,
  LuRotateCw,
  LuSearch,
  LuTrophy,
  LuUser,
  LuX
} from 'react-icons/lu';
import toast from 'react-hot-toast';
import { useLanguage } from '../hooks/useLanguage';
import Sidebar from '../components/layout/Sidebar';
import ModalDialog from '../components/common/ModalDialog';
import { getGlobalLeaderboard } from '../services/contestApi';
import { preloadYoloProctorModel } from '../hooks/useYoloProctor';
import { animateCounter } from '../utils/studentMotion';
import './Contests.css';

const TZ_OFFSETS = {
  'Asia/Dhaka': '+06:00',
  'Asia/Kolkata': '+05:30',
  'Asia/Dubai': '+04:00',
  'Europe/London': '+00:00',
  'America/New_York': '-05:00',
  'Asia/Tokyo': '+09:00',
  'Asia/Singapore': '+08:00',
  'Australia/Sydney': '+10:00'
};

const SUBJECT_LABELS = {
  Physics: { en: 'Physics', bn: 'পদার্থবিজ্ঞান' },
  Chemistry: { en: 'Chemistry', bn: 'রসায়ন' },
  'Higher Math': { en: 'Higher Math', bn: 'উচ্চতর গণিত' },
  Biology: { en: 'Biology', bn: 'জীববিজ্ঞান' },
  ICT: { en: 'ICT', bn: 'তথ্য ও যোগাযোগ প্রযুক্তি' },
  English: { en: 'English', bn: 'ইংরেজি' },
  Bangla: { en: 'Bangla', bn: 'বাংলা' }
};

const HSC_BATCH_OPTIONS = ['HSC 2025', 'HSC 2026', 'HSC 2027', 'HSC 2028'];
const LEADERBOARD_PREVIEW_LIMIT = 10;

const numberFormat = new Intl.NumberFormat();
const signedFormat = new Intl.NumberFormat(undefined, { signDisplay: 'exceptZero' });

function getStartMs(contest) {
  const tz = contest.startTime?.timezone || 'Asia/Dhaka';
  const offset = TZ_OFFSETS[tz] || '+06:00';
  let hour = contest.startTime?.hour || 12;
  const minute = contest.startTime?.minute || 0;
  const period = contest.startTime?.period || 'AM';
  if (period === 'PM' && hour < 12) hour += 12;
  if (period === 'AM' && hour === 12) hour = 0;
  const pad = (num) => String(num).padStart(2, '0');
  return new Date(`${contest.date}T${pad(hour)}:${pad(minute)}:00${offset}`).getTime();
}

function getContestTimeInfo(contest, now, language) {
  const startMs = getStartMs(contest);
  const startDate = new Date(startMs);
  const durationHours = contest.duration?.hours || 0;
  const durationMinutes = contest.duration?.minutes || 0;
  const endDate = new Date(startMs + (durationHours * 60 * 60 * 1000) + (durationMinutes * 60 * 1000));

  const diffToStart = startDate - now;
  const diffToEnd = endDate - now;

  if (diffToStart > 0) {
    const d = Math.floor(diffToStart / (1000 * 60 * 60 * 24));
    const h = Math.floor((diffToStart % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const m = Math.floor((diffToStart % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((diffToStart % (1000 * 60)) / 1000);
    const pad = (n) => String(n).padStart(2, '0');
    const countdown = d > 0 ? `${d}d ${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(h)}:${pad(m)}:${pad(s)}`;

    return {
      status: 'upcoming',
      badgeText: language === 'en' ? 'Upcoming' : 'আসন্ন',
      countdownLabel: language === 'en' ? 'Starts in' : 'শুরু হতে',
      countdownText: countdown,
      startDate,
      endDate
    };
  }

  if (diffToEnd > 0) {
    const h = Math.floor((diffToEnd % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
    const m = Math.floor((diffToEnd % (1000 * 60 * 60)) / (1000 * 60));
    const s = Math.floor((diffToEnd % (1000 * 60)) / 1000);
    const pad = (n) => String(n).padStart(2, '0');

    return {
      status: 'running',
      badgeText: language === 'en' ? 'Live' : 'চলমান',
      countdownLabel: language === 'en' ? 'Ends in' : 'শেষ হতে',
      countdownText: `${pad(h)}:${pad(m)}:${pad(s)}`,
      startDate,
      endDate
    };
  }

  return {
    status: 'ended',
    badgeText: language === 'en' ? 'Ended' : 'সম্পন্ন',
    countdownLabel: '',
    countdownText: language === 'en' ? 'Ended' : 'সম্পন্ন',
    startDate,
    endDate
  };
}

function formatDuration(duration) {
  const h = duration?.hours || 0;
  const m = duration?.minutes || 0;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function formatStartTime(startTime) {
  if (!startTime) return '';
  return `${startTime.hour}:${String(startTime.minute).padStart(2, '0')} ${startTime.period}`;
}

function validateRegistrationField(field, value, language) {
  const trimmed = String(value || '').trim();
  if (field === 'name' && !trimmed) {
    return language === 'en' ? 'Enter your full name' : 'আপনার পূর্ণ নাম লিখুন';
  }
  if (field === 'phone') {
    if (!trimmed) return language === 'en' ? 'Enter a phone number' : 'ফোন নম্বর লিখুন';
    if (!/^[+\d\s-]{8,18}$/.test(trimmed)) {
      return language === 'en' ? 'Enter a valid phone number (8–15 digits)' : 'সঠিক ফোন নম্বর দিন';
    }
  }
  if (field === 'college' && !trimmed) {
    return language === 'en' ? 'Enter your college or institution' : 'কলেজ বা শিক্ষা প্রতিষ্ঠানের নাম লিখুন';
  }
  if (field === 'hscBatch' && !trimmed) {
    return language === 'en' ? 'Select your HSC batch' : 'আপনার HSC ব্যাচ নির্বাচন করুন';
  }
  return '';
}

function AnimatedStat({ value, prefix = '', suffix = '' }) {
  const ref = useRef(null);
  const formatted = `${prefix}${numberFormat.format(value)}${suffix}`;

  useEffect(() => {
    if (!Number.isFinite(Number(value)) || Number(value) <= 0) return undefined;
    return animateCounter(
      ref.current,
      value,
      (v) => `${prefix}${numberFormat.format(Math.round(v))}${suffix}`,
      { duration: 600, delay: 0 }
    );
  }, [value, prefix, suffix]);

  return <strong ref={ref} className="ns-num">{formatted}</strong>;
}

function TableLoadingSkeleton({ rows = 3, label }) {
  return (
    <div className="ct-skeleton" role="status" aria-label={label}>
      {Array.from({ length: rows }, (_, idx) => (
        <div key={idx} className="ct-skeleton__row" aria-hidden="true">
          <span className="ct-skeleton__bar ct-skeleton__bar--wide" />
          <span className="ct-skeleton__bar ct-skeleton__bar--mid" />
          <span className="ct-skeleton__bar ct-skeleton__bar--sm" />
        </div>
      ))}
    </div>
  );
}

const ContestKpiStrip = memo(function ContestKpiStrip({
  language,
  contestsLoading,
  lbLoading,
  liveCount,
  scheduledCount,
  registeredCount,
  participatedCount,
  lbMe
}) {
  const kpis = [
    {
      key: 'active',
      tone: '1',
      label: language === 'en' ? 'Live & upcoming' : 'চলমান ও আসন্ন',
      icon: liveCount > 0 ? LuRadio : LuCalendar,
      loading: contestsLoading,
      value: scheduledCount,
      prefix: '',
      meta: liveCount > 0
        ? [language === 'en' ? `${numberFormat.format(liveCount)} live right now` : `${numberFormat.format(liveCount)}টি চলছে`]
        : [language === 'en' ? 'Ready to schedule' : 'আসন্ন তালিকা']
    },
    {
      key: 'registered',
      tone: '2',
      label: language === 'en' ? 'Registered' : 'নিবন্ধিত',
      icon: LuCircleCheck,
      loading: contestsLoading,
      value: registeredCount,
      prefix: '',
      meta: [
        registeredCount > 0
          ? (language === 'en' ? 'Seats confirmed' : 'আসন নিশ্চিত')
          : (language === 'en' ? 'Register before start' : 'শুরুর আগে নিবন্ধন করুন')
      ]
    },
    {
      key: 'rank',
      tone: '3',
      label: language === 'en' ? 'Global rank' : 'গ্লোবাল র‍্যাংক',
      icon: LuTrophy,
      loading: lbLoading,
      value: lbMe ? lbMe.rank : null,
      prefix: '#',
      meta: lbMe
        ? [
            lbMe.rankTitle || (language === 'en' ? 'Rated' : 'রেটেড'),
            language === 'en'
              ? `${numberFormat.format(lbMe.contestsPlayed || 0)} rated`
              : `${numberFormat.format(lbMe.contestsPlayed || 0)}টি রেটেড`
          ]
        : [language === 'en' ? 'Unrated so far' : 'এখনো রেটেড নন']
    },
    {
      key: 'score',
      tone: '4',
      label: lbMe
        ? (language === 'en' ? 'Elo rating' : 'ইলো রেটিং')
        : (language === 'en' ? 'Completed' : 'সম্পন্ন'),
      icon: LuAward,
      loading: lbMe ? lbLoading : contestsLoading,
      value: lbMe ? (lbMe.rating || 0) : participatedCount,
      prefix: '',
      meta: lbMe
        ? [
            language === 'en'
              ? `${numberFormat.format(lbMe.contestPoints || 0)} pts earned`
              : `${numberFormat.format(lbMe.contestPoints || 0)} পয়েন্ট`
          ]
        : [
            language === 'en'
              ? 'Past contests completed'
              : 'বিগত কনটেস্টে অংশগ্রহণ'
          ]
    }
  ];

  return (
    <dl className="ct-kpi-grid" aria-label={language === 'en' ? 'Contest overview' : 'কনটেস্ট সারসংক্ষেপ'}>
      {kpis.map(({ key, tone, label, icon: Icon, loading, value, prefix, meta }) => (
        <div
          key={key}
          className={`ct-kpi ct-kpi--tone-${tone}`}
          data-ns-kpi=""
        >
          <div className="ct-kpi__head">
            <dt>{label}</dt>
            <span className="ct-kpi__icon" aria-hidden="true">
              <Icon size={17} strokeWidth={1.85} />
            </span>
          </div>
          <dd>
            {loading ? (
              <span className="ct-kpi__placeholder" aria-hidden="true" />
            ) : value !== null && value !== undefined ? (
              <AnimatedStat value={value} prefix={prefix} />
            ) : (
              <strong className="ns-num">—</strong>
            )}
            <div className="ct-kpi__meta">
              {meta.map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </dd>
        </div>
      ))}
    </dl>
  );
});

const TopStandingsCard = memo(function TopStandingsCard({
  language,
  lbBy,
  lbRows,
  lbMe,
  lbLoading,
  lbError,
  leaderboardHref,
  onRetry
}) {
  const topThree = useMemo(() => lbRows.slice(0, 3), [lbRows]);
  const metricLabel = lbBy === 'points'
    ? (language === 'en' ? 'Points' : 'পয়েন্ট')
    : (language === 'en' ? 'Rating' : 'রেটিং');

  const formatMetric = (row) => (
    lbBy === 'points'
      ? `${numberFormat.format(row.contestPoints || 0)} ${language === 'en' ? 'pts' : 'পয়েন্ট'}`
      : numberFormat.format(row.rating || 0)
  );

  return (
    <aside
      className="ct-podium-card"
      data-ns-card=""
      aria-label={language === 'en' ? 'Top standings' : 'শীর্ষ র‍্যাংকিং'}
    >
      <div className="ct-podium-card__head">
        <div>
          <span className="ct-eyebrow">
            {language === 'en' ? 'Top standings' : 'শীর্ষ তালিকা'}
          </span>
          <p className="ct-podium-card__title">
            {language === 'en' ? `Leaders by ${metricLabel.toLowerCase()}` : `${metricLabel} অনুযায়ী শীর্ষ`}
          </p>
        </div>
        <a href={leaderboardHref} className="ct-podium-card__jump">
          <span>{language === 'en' ? 'Full list' : 'সব দেখুন'}</span>
          <LuArrowDown size={14} strokeWidth={1.85} aria-hidden="true" />
        </a>
      </div>

      {lbLoading ? (
        <TableLoadingSkeleton
          rows={3}
          label={language === 'en' ? 'Loading top standings' : 'শীর্ষ র‍্যাংকিং লোড হচ্ছে'}
        />
      ) : lbError ? (
        <div className="ct-podium-card__empty" role="alert">
          <p>{language === 'en' ? 'Could not load standings' : 'র‍্যাংকিং লোড করা যায়নি'}</p>
          <button
            type="button"
            className="ct-btn ct-btn--secondary"
            aria-label={language === 'en' ? 'Retry loading top standings' : 'শীর্ষ তালিকা আবার লোড করুন'}
            onClick={onRetry}
          >
            <LuRotateCw size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{language === 'en' ? 'Retry' : 'আবার চেষ্টা করুন'}</span>
          </button>
        </div>
      ) : topThree.length === 0 ? (
        <div className="ct-podium-card__empty">
          <p>{language === 'en' ? 'No ranked participants yet' : 'এখনো কোনো র‍্যাংকড অংশগ্রহণকারী নেই'}</p>
        </div>
      ) : (
        <>
          <ol className="ct-podium-list">
            {topThree.map((row) => {
              const isMe = lbMe && row._id && String(row._id) === String(lbMe._id);
              return (
                <li
                  key={row._id || row.rank}
                  className={`ct-podium-row${isMe ? ' ct-podium-row--me' : ''}`}
                >
                  <span className="ct-rank" data-top={String(row.rank)}>
                    {numberFormat.format(row.rank)}
                  </span>
                  <div className="ct-podium-row__copy">
                    <span className="ct-student-name">
                      {row.name || row.username || (language === 'en' ? 'Student' : 'শিক্ষার্থী')}
                      {isMe && (
                        <span className="ct-you-tag">
                          {language === 'en' ? 'You' : 'আপনি'}
                        </span>
                      )}
                    </span>
                    <span className="ct-muted-text">
                      {row.rankTitle || `${numberFormat.format(row.contestsPlayed || 0)} ${language === 'en' ? 'contests' : 'কনটেস্ট'}`}
                    </span>
                  </div>
                  <strong className="ct-podium-row__val ns-num">{formatMetric(row)}</strong>
                </li>
              );
            })}
          </ol>

          {lbMe && (
            <div className="ct-podium-card__me">
              <span className="ct-muted-text">
                {language === 'en' ? 'Your position' : 'আপনার অবস্থান'}
              </span>
              <strong className="ns-num">
                #{numberFormat.format(lbMe.rank)} · {formatMetric(lbMe)}
              </strong>
            </div>
          )}
        </>
      )}
    </aside>
  );
});

const ContestFilterBar = memo(function ContestFilterBar({
  idPrefix,
  searchQuery,
  setSearchQuery,
  levelFilter,
  setLevelFilter,
  typeFilter,
  setTypeFilter,
  language
}) {
  const hasFilters = Boolean(searchQuery.trim() || levelFilter !== 'all' || typeFilter !== 'all');
  const searchId = `${idPrefix}-search`;
  const levelId = `${idPrefix}-level`;
  const formatId = `${idPrefix}-format`;

  return (
    <div className="ct-toolbar" role="search" aria-label={language === 'en' ? 'Filter contests' : 'কনটেস্ট ফিল্টার'}>
      <div className="ct-search">
        <label htmlFor={searchId} className="ct-sr-only">
          {language === 'en' ? 'Search contests' : 'কনটেস্ট খুঁজুন'}
        </label>
        <LuSearch className="ct-search__icon" size={16} strokeWidth={1.75} aria-hidden="true" />
        <input
          id={searchId}
          type="search"
          placeholder={language === 'en' ? 'Search' : 'খুঁজুন'}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="ct-search__input"
        />
      </div>

      <div className="ct-filters">
        <label htmlFor={levelId} className="ct-sr-only">
          {language === 'en' ? 'Filter by level' : 'লেভেল নির্বাচন'}
        </label>
        <select
          id={levelId}
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          className="ct-select"
        >
          <option value="all">{language === 'en' ? 'All levels' : 'সকল লেভেল'}</option>
          <option value="hsc">HSC</option>
          <option value="admission">{language === 'en' ? 'Admission' : 'এডমিশন'}</option>
        </select>

        <label htmlFor={formatId} className="ct-sr-only">
          {language === 'en' ? 'Filter by format' : 'ফরম্যাট নির্বাচন'}
        </label>
        <select
          id={formatId}
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="ct-select"
        >
          <option value="all">{language === 'en' ? 'All formats' : 'সকল ফরম্যাট'}</option>
          <option value="mcq">MCQ</option>
          <option value="cq">CQ</option>
          <option value="both">{language === 'en' ? 'Mixed' : 'মিশ্রিত'}</option>
        </select>

        {hasFilters && (
          <button
            type="button"
            className="ct-clear"
            onClick={() => {
              setSearchQuery('');
              setLevelFilter('all');
              setTypeFilter('all');
            }}
          >
            {language === 'en' ? 'Reset' : 'রিসেট'}
          </button>
        )}
      </div>
    </div>
  );
});

const GlobalLeaderboardSection = memo(function GlobalLeaderboardSection({
  headingId,
  language,
  lbBy,
  lbRows,
  lbMe,
  lbLoading,
  lbError,
  onMetricChange,
  onRetry
}) {
  const [expanded, setExpanded] = useState(false);

  const lbMetricLabel = lbBy === 'points'
    ? (language === 'en' ? 'Points' : 'পয়েন্ট')
    : (language === 'en' ? 'Rating' : 'রেটিং');

  const formatLbValue = (row) => (
    lbBy === 'points'
      ? numberFormat.format(row.contestPoints || 0)
      : `${numberFormat.format(row.rating || 0)} · ${row.rankTitle}`
  );

  const visibleRows = expanded ? lbRows : lbRows.slice(0, LEADERBOARD_PREVIEW_LIMIT);
  const canExpand = lbRows.length > LEADERBOARD_PREVIEW_LIMIT;

  return (
    <section className="ct-section" aria-labelledby={headingId}>
      <div className="ct-section-head">
        <div>
          <h2 id={headingId}>
            {language === 'en' ? 'Global leaderboard' : 'গ্লোবাল লিডারবোর্ড'}
          </h2>
          <p>
            {language === 'en'
              ? 'Standings across all rated contest participants'
              : 'সকল রেটেড কনটেস্ট অংশগ্রহণকারীর সম্মিলিত তালিকা'}
          </p>
        </div>

        <div
          className="ct-segmented"
          role="group"
          aria-label={language === 'en' ? 'Leaderboard metric' : 'লিডারবোর্ড মাপকাঠি'}
        >
          {['points', 'rating'].map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={lbBy === key}
              onClick={() => onMetricChange(key)}
              className={`ct-segmented__btn${lbBy === key ? ' is-active' : ''}`}
            >
              {key === 'points'
                ? (language === 'en' ? 'By points' : 'পয়েন্ট অনুযায়ী')
                : (language === 'en' ? 'By rating' : 'রেটিং অনুযায়ী')}
            </button>
          ))}
        </div>
      </div>

      <div className="ct-panel" data-ns-card="">
        {lbMe && (
          <div className="ct-my-rank">
            <div className="ct-my-rank__left">
              <span className="ct-muted-text">
                {language === 'en' ? 'Standing' : 'আপনার অবস্থান'}
              </span>
              <strong className="ct-my-rank__pos">#{numberFormat.format(lbMe.rank)}</strong>
            </div>
            <div className="ct-my-rank__right">
              <span className="ct-muted-text">{lbMetricLabel}</span>
              <strong>{formatLbValue(lbMe)}</strong>
            </div>
          </div>
        )}

        <div className="ct-lb-stage">
          {lbLoading ? (
            <TableLoadingSkeleton
              rows={4}
              label={language === 'en' ? 'Loading leaderboard' : 'লিডারবোর্ড লোড হচ্ছে'}
            />
          ) : lbError ? (
            <div className="ct-empty" role="alert">
              <LuCircleAlert className="ct-empty__icon" size={16} strokeWidth={1.75} aria-hidden="true" />
              <p>{language === 'en' ? 'Could not load the leaderboard' : 'লিডারবোর্ড লোড করা যায়নি'}</p>
              <button
                type="button"
                className="ct-btn ct-btn--secondary"
                aria-label={language === 'en' ? 'Retry loading leaderboard' : 'লিডারবোর্ড আবার লোড করুন'}
                onClick={onRetry}
              >
                <LuRotateCw size={16} strokeWidth={1.75} aria-hidden="true" />
                <span>{language === 'en' ? 'Retry' : 'আবার চেষ্টা করুন'}</span>
              </button>
            </div>
          ) : lbRows.length === 0 ? (
            <div className="ct-empty">
              <p>{language === 'en' ? 'No ranked participants yet' : 'এখনো কোনো র‍্যাংকড অংশগ্রহণকারী নেই'}</p>
            </div>
          ) : (
            <>
              <div
                className="ct-table-wrap"
                tabIndex={0}
                role="region"
                aria-label={language === 'en' ? 'Global leaderboard' : 'গ্লোবাল লিডারবোর্ড'}
              >
                <table className="ct-table ct-table--lb">
                  <caption className="ct-sr-only">
                    {language === 'en' ? 'Global leaderboard standings' : 'গ্লোবাল লিডারবোর্ড র‍্যাংকিং'}
                  </caption>
                  <thead>
                    <tr>
                      <th scope="col" className="ct-rank-col">{language === 'en' ? 'Rank' : 'র‍্যাংক'}</th>
                      <th scope="col">{language === 'en' ? 'Student' : 'শিক্ষার্থী'}</th>
                      <th scope="col" className="ct-num-col">{lbMetricLabel}</th>
                      <th scope="col" className="ct-num-col">{language === 'en' ? 'Contests' : 'কনটেস্ট'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleRows.map((row) => {
                      const isMe = lbMe && row._id && String(row._id) === String(lbMe._id);
                      return (
                        <tr
                          key={row._id || row.rank}
                          className={`ct-row${isMe ? ' ct-row--me' : ''}`}
                        >
                          <th scope="row" className="ct-rank-col" data-label={language === 'en' ? 'Rank' : 'র‍্যাংক'}>
                            <span
                              className="ct-rank"
                              data-top={row.rank <= 3 ? String(row.rank) : undefined}
                            >
                              {numberFormat.format(row.rank)}
                            </span>
                          </th>
                          <td data-label={language === 'en' ? 'Student' : 'শিক্ষার্থী'}>
                            <span className="ct-student-name">
                              {row.name || row.username || (language === 'en' ? 'Student' : 'শিক্ষার্থী')}
                              {isMe && (
                                <span className="ct-you-tag">
                                  {language === 'en' ? 'You' : 'আপনি'}
                                </span>
                              )}
                            </span>
                          </td>
                          <td className="ct-num-col" data-label={lbMetricLabel}>
                            <span className="ct-primary-text">{formatLbValue(row)}</span>
                          </td>
                          <td className="ct-num-col" data-label={language === 'en' ? 'Contests' : 'কনটেস্ট'}>
                            <span className="ct-secondary-text">
                              {numberFormat.format(row.contestsPlayed || 0)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {canExpand && (
                <div className="ct-panel-footer">
                  <button
                    type="button"
                    className="ct-btn ct-btn--ghost"
                    aria-expanded={expanded}
                    onClick={() => setExpanded((prev) => !prev)}
                  >
                    {expanded
                      ? (language === 'en' ? `Show top ${LEADERBOARD_PREVIEW_LIMIT}` : `শীর্ষ ${LEADERBOARD_PREVIEW_LIMIT} জন দেখুন`)
                      : (language === 'en' ? `Show all ${numberFormat.format(lbRows.length)} participants` : `সব ${numberFormat.format(lbRows.length)} জন দেখুন`)}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
});

export default function Contests() {
  const { language } = useLanguage();
  const navigate = useNavigate();
  const pageId = useId();
  const rowHeadingRefs = useRef(new Map());

  const [user, setUser] = useState(() => ({
    name: localStorage.getItem('topkorbo_name') || '',
    avatar: localStorage.getItem('topkorbo_avatar') || '',
    email: localStorage.getItem('topkorbo_email') || '',
    role: localStorage.getItem('topkorbo_role') || 'student',
    collegeName: localStorage.getItem('topkorbo_collegeName') || '',
    hscBatch: localStorage.getItem('topkorbo_hscBatch') || '',
    phoneNumber: localStorage.getItem('topkorbo_phoneNumber') || ''
  }));

  const [contests, setContests] = useState([]);
  const [contestsLoading, setContestsLoading] = useState(true);
  const [contestsError, setContestsError] = useState(false);
  const [contestsAttempt, setContestsAttempt] = useState(0);
  const [now, setNow] = useState(() => new Date());

  const [showRegModal, setShowRegModal] = useState(false);
  const [regContest, setRegContest] = useState(null);
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCollege, setRegCollege] = useState('');
  const [regHscBatch, setRegHscBatch] = useState('');
  const [regTouched, setRegTouched] = useState({});
  const [focusRowId, setFocusRowId] = useState('');

  const [upcomingSearch, setUpcomingSearch] = useState('');
  const [upcomingLevelFilter, setUpcomingLevelFilter] = useState('all');
  const [upcomingTypeFilter, setUpcomingTypeFilter] = useState('all');

  const [pastSearch, setPastSearch] = useState('');
  const [pastLevelFilter, setPastLevelFilter] = useState('all');
  const [pastTypeFilter, setPastTypeFilter] = useState('all');

  const [selectedResult, setSelectedResult] = useState(null);
  const [resultContestName, setResultContestName] = useState('');
  const [showResultModal, setShowResultModal] = useState(false);
  const [loadingResultId, setLoadingResultId] = useState('');
  const [registeringContestId, setRegisteringContestId] = useState('');

  const [lbBy, setLbBy] = useState('points');
  const [lbRows, setLbRows] = useState([]);
  const [lbMe, setLbMe] = useState(null);
  const [lbLoading, setLbLoading] = useState(true);
  const [lbError, setLbError] = useState(false);
  const [lbAttempt, setLbAttempt] = useState(0);

  const activeTab = 'contests';

  const {
    currentOrUpcoming,
    past,
    liveCount,
    registeredCount,
    participatedCount,
    highlightContest
  } = useMemo(() => {
    const active = [];
    const ended = [];
    let running = 0;
    let registered = 0;
    let participated = 0;

    contests.forEach((c) => {
      const info = getContestTimeInfo(c, now, language);
      if (info.status === 'ended') {
        if (c.hasParticipated) participated += 1;
        ended.push(c);
      } else {
        if (info.status === 'running') running += 1;
        if (c.hasRegistered) registered += 1;
        active.push(c);
      }
    });

    const orderedActive = [...active].sort((a, b) => {
      const aRunning = getContestTimeInfo(a, now, language).status === 'running';
      const bRunning = getContestTimeInfo(b, now, language).status === 'running';
      if (aRunning && !bRunning) return -1;
      if (!aRunning && bRunning) return 1;
      return getStartMs(a) - getStartMs(b);
    });

    return {
      currentOrUpcoming: orderedActive,
      past: ended,
      liveCount: running,
      registeredCount: registered,
      participatedCount: participated,
      highlightContest: orderedActive[0] || null
    };
  }, [contests, now, language]);

  // Tick live countdowns only when active contests exist and no modal blocks interaction.
  const shouldTick = currentOrUpcoming.length > 0 && !showRegModal && !showResultModal;
  useEffect(() => {
    if (!shouldTick) return undefined;
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, [shouldTick]);

  // Restore focus to the updated contest row when registration replaces the opener button.
  useEffect(() => {
    if (!focusRowId || showRegModal) return;
    const target = rowHeadingRefs.current.get(focusRowId);
    if (target) target.focus();
  }, [focusRowId, showRegModal]);

  useEffect(() => {
    const token = localStorage.getItem('topkorbo_token');
    if (!token) {
      navigate('/');
      return undefined;
    }

    let cancelled = false;
    const backendBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    const headers = { Authorization: `Bearer ${token}` };

    const fetchUserData = async () => {
      try {
        const response = await fetch(`${backendBaseUrl}/auth/me`, { headers });
        if (response.status === 401) {
          localStorage.removeItem('topkorbo_token');
          navigate('/');
          return;
        }
        const resData = await response.json();
        if (!cancelled && resData.success && resData.data) {
          const u = resData.data;
          setUser({
            name: u.name,
            avatar: u.avatar || '',
            email: u.email,
            role: u.role,
            collegeName: u.collegeName || '',
            hscBatch: u.hscBatch || '',
            phoneNumber: u.phoneNumber || ''
          });
          localStorage.setItem('topkorbo_name', u.name);
          localStorage.setItem('topkorbo_avatar', u.avatar || '');
          localStorage.setItem('topkorbo_email', u.email);
          localStorage.setItem('topkorbo_role', u.role);
          localStorage.setItem('topkorbo_collegeName', u.collegeName || '');
          localStorage.setItem('topkorbo_hscBatch', u.hscBatch || '');
          localStorage.setItem('topkorbo_phoneNumber', u.phoneNumber || '');
        }
      } catch (err) {
        console.error('Error fetching user data on contests page:', err);
      }
    };

    const fetchAllUpcomingContests = async () => {
      try {
        const response = await fetch(`${backendBaseUrl}/contests/upcoming`, { headers });
        const resData = await response.json();
        if (!response.ok || !resData.success) {
          throw new Error(resData.message || 'Failed to load contests');
        }
        if (!cancelled) {
          setContests(resData.data || []);
          setContestsError(false);
        }
      } catch (err) {
        console.error('Error fetching contests:', err);
        if (!cancelled) {
          setContestsError(true);
        }
      } finally {
        if (!cancelled) setContestsLoading(false);
      }
    };

    fetchUserData();
    fetchAllUpcomingContests();
    return () => { cancelled = true; };
  }, [navigate, contestsAttempt]);

  const handleRetryContests = useCallback(() => {
    setContestsLoading(true);
    setContestsError(false);
    setContestsAttempt((n) => n + 1);
  }, []);

  const handleLeaderboardMetric = useCallback((nextBy) => {
    if (nextBy === lbBy) return;
    setLbLoading(true);
    setLbError(false);
    setLbBy(nextBy);
  }, [lbBy]);

  const handleRetryLeaderboard = useCallback(() => {
    setLbLoading(true);
    setLbError(false);
    setLbAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    getGlobalLeaderboard(lbBy, 50)
      .then((data) => {
        if (cancelled) return;
        setLbRows(data?.leaderboard || []);
        setLbMe(data?.me || null);
        setLbError(false);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Leaderboard fetch failed:', err);
        setLbError(true);
      })
      .finally(() => {
        if (!cancelled) setLbLoading(false);
      });
    return () => { cancelled = true; };
  }, [lbBy, lbAttempt]);

  const getAdmissionTypeLabel = (type) => {
    if (type === 'varsity') return language === 'en' ? 'University' : 'বিশ্ববিদ্যালয়';
    if (type === 'medical') return language === 'en' ? 'Medical' : 'মেডিকেল';
    if (type === 'engineering') return language === 'en' ? 'Engineering' : 'ইঞ্জিনিয়ারিং';
    return type || '';
  };

  const getAdmissionSubtypeLabel = (subtype) => {
    if (!subtype) return '';
    if (subtype === 'science') return language === 'en' ? 'Science' : 'বিজ্ঞান';
    if (subtype === 'commerce') return language === 'en' ? 'Commerce' : 'ব্যবসায় শিক্ষা';
    if (subtype === 'arts') return language === 'en' ? 'Humanities' : 'মানবিক';
    if (subtype === 'iba') return 'IBA';
    return subtype;
  };

  const getSubjectLabel = (sub) => {
    const mapped = SUBJECT_LABELS[sub];
    return mapped ? (language === 'en' ? mapped.en : mapped.bn) : sub;
  };

  const getFormatLabel = (qtype) => {
    if (qtype === 'mcq') return 'MCQ';
    if (qtype === 'cq') return 'CQ';
    if (qtype === 'written') return language === 'en' ? 'Written' : 'লিখিত';
    return language === 'en' ? 'MCQ & Written' : 'MCQ ও লিখিত';
  };

  const formatDate = (dateStr) => {
    try {
      const d = new Date(`${dateStr}T00:00:00`);
      return d.toLocaleDateString(language === 'en' ? 'en-US' : 'bn-BD', {
        year: 'numeric', month: 'short', day: 'numeric'
      });
    } catch {
      return dateStr;
    }
  };

  const getScopeSummary = (contest) => {
    const levelLabel = contest.level === 'hsc'
      ? 'HSC'
      : (language === 'en' ? 'Admission' : 'এডমিশন');

    if (contest.level === 'hsc') {
      const subjects = (contest.subjects || []).map(getSubjectLabel).filter(Boolean).join(', ');
      return {
        primary: subjects ? `${levelLabel} · ${subjects}` : levelLabel,
        secondary: getFormatLabel(contest.questionType)
      };
    }

    const parts = [
      getAdmissionTypeLabel(contest.admissionType),
      getAdmissionSubtypeLabel(contest.admissionSubtype)
    ].filter(Boolean);

    return {
      primary: parts.length ? `${levelLabel} · ${parts.join(' / ')}` : levelLabel,
      secondary: getFormatLabel(contest.questionType)
    };
  };

  const regErrors = useMemo(() => ({
    name: validateRegistrationField('name', regName, language),
    phone: validateRegistrationField('phone', regPhone, language),
    college: validateRegistrationField('college', regCollege, language),
    hscBatch: validateRegistrationField('hscBatch', regHscBatch, language)
  }), [regName, regPhone, regCollege, regHscBatch, language]);

  const batchOptions = useMemo(() => {
    if (regHscBatch && !HSC_BATCH_OPTIONS.includes(regHscBatch)) {
      return [regHscBatch, ...HSC_BATCH_OPTIONS];
    }
    return HSC_BATCH_OPTIONS;
  }, [regHscBatch]);

  const openRegistrationModal = (contest) => {
    setFocusRowId('');
    setRegContest({ _id: contest._id, name: contest.name });
    setRegName(user.name || '');
    setRegEmail(user.email || '');
    setRegPhone(user.phoneNumber || '');
    setRegCollege(user.collegeName || '');
    setRegHscBatch(user.hscBatch || '');
    setRegTouched({});
    setShowRegModal(true);
  };

  const closeRegistrationModal = () => {
    setShowRegModal(false);
    setNow(new Date());
  };

  const handleConfirmRegistration = async (e) => {
    e.preventDefault();
    setRegTouched({ name: true, phone: true, college: true, hscBatch: true });

    if (regErrors.name || regErrors.phone || regErrors.college || regErrors.hscBatch) {
      return;
    }

    const contestId = regContest?._id;
    if (!contestId) return;

    setRegisteringContestId(contestId);
    try {
      const token = localStorage.getItem('topkorbo_token');
      const backendBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const response = await fetch(`${backendBaseUrl}/contests/${contestId}/register`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: regName.trim(),
          phoneNumber: regPhone.trim(),
          collegeName: regCollege.trim(),
          hscBatch: regHscBatch.trim()
        })
      });
      const resData = await response.json();
      if (resData.success) {
        toast.success(language === 'en' ? 'Registration confirmed' : 'নিবন্ধন সম্পন্ন হয়েছে');
        setContests((prev) => prev.map((c) => (
          c._id === contestId ? { ...c, hasRegistered: true } : c
        )));
        setUser((prev) => ({
          ...prev,
          name: regName.trim(),
          phoneNumber: regPhone.trim(),
          collegeName: regCollege.trim(),
          hscBatch: regHscBatch.trim()
        }));
        localStorage.setItem('topkorbo_name', regName.trim());
        localStorage.setItem('topkorbo_collegeName', regCollege.trim());
        localStorage.setItem('topkorbo_hscBatch', regHscBatch.trim());
        localStorage.setItem('topkorbo_phoneNumber', regPhone.trim());
        setFocusRowId(contestId);
        setShowRegModal(false);
        setNow(new Date());
      } else {
        toast.error(resData.message || (language === 'en' ? 'Registration failed' : 'নিবন্ধন ব্যর্থ'));
      }
    } catch (err) {
      console.error('Error registering for contest:', err);
      toast.error(language === 'en' ? 'Network error' : 'নেটওয়ার্ক সমস্যা');
    } finally {
      setRegisteringContestId('');
    }
  };

  const handleParticipate = async (contestId, isPractice = false) => {
    const contestObj = contests.find((c) => c._id === contestId);
    if (contestObj && contestObj.hasParticipated) {
      const timeInfo = getContestTimeInfo(contestObj, now, language);
      if (timeInfo.status === 'running') {
        toast.error(
          language === 'en'
            ? 'You have already participated in this contest'
            : 'আপনি ইতিমধ্যে এই কনটেস্টে অংশ নিয়েছেন'
        );
        return;
      }
    }
    if (!isPractice) preloadYoloProctorModel().catch(() => {});
    try {
      const token = localStorage.getItem('topkorbo_token');
      const backendBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const response = await fetch(`${backendBaseUrl}/contests/${contestId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const resData = await response.json();
      if (resData.success && resData.data) {
        const populatedContest = resData.data;

        if (!populatedContest.questions || populatedContest.questions.length === 0) {
          toast.error(language === 'en' ? 'This contest has no questions yet' : 'এই কনটেস্টে কোনো প্রশ্ন নেই');
          return;
        }

        [
          'mock_test_step',
          'mock_test_subject_ids',
          'mock_test_chapters',
          'mock_test_selected_topics',
          'mock_exam_standard',
          'mock_question_type',
          'mock_total_questions',
          'mock_exam_duration',
          'mock_negative_marking',
          'mock_exam_questions',
          'mock_exam_config',
          'mock_exam_from_qbank',
          'mock_exam_answers',
          'mock_exam_end_time',
          'mock_exam_submitted',
          'mock_exam_review_mode',
          'mock_exam_time_left',
          'mock_exam_written_answers',
          'mock_exam_ai_evals',
          'mock_exam_submitted_keys',
          'mock_exam_visited_indexes',
          'mock_exam_active_idx'
        ].forEach((key) => sessionStorage.removeItem(key));

        sessionStorage.setItem('mock_exam_questions', JSON.stringify(populatedContest.questions));
        sessionStorage.setItem('mock_exam_config', JSON.stringify({
          duration: (populatedContest.duration.hours * 60) + populatedContest.duration.minutes,
          negativeMarking: true,
          questionType: populatedContest.questionType,
          standard: populatedContest.name,
          totalQuestions: populatedContest.questions.length,
          contestId: populatedContest._id,
          isPractice
        }));
        sessionStorage.setItem('mock_exam_from_qbank', 'false');

        navigate('/mock-test/exam');
      } else {
        toast.error(resData.message || (language === 'en' ? 'Could not enter contest' : 'কনটেস্টে প্রবেশ করা যায়নি'));
      }
    } catch (err) {
      console.error('Error starting contest exam:', err);
      toast.error(language === 'en' ? 'Network error while entering contest' : 'কনটেস্ট শুরু করতে নেটওয়ার্ক সমস্যা হয়েছে');
    }
  };

  const handleViewResult = async (contest) => {
    setLoadingResultId(contest._id);
    try {
      const token = localStorage.getItem('topkorbo_token');
      const backendBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
      const response = await fetch(`${backendBaseUrl}/contests/${contest._id}/result`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const resData = await response.json();
      if (resData.success && resData.data) {
        setSelectedResult(resData.data);
        setResultContestName(contest.name);
        setShowResultModal(true);
      } else {
        toast.error(resData.message || (language === 'en' ? 'Could not load contest result' : 'ফলাফল লোড করা যায়নি'));
      }
    } catch (err) {
      console.error('Error fetching contest result:', err);
      toast.error(language === 'en' ? 'Network error while loading result' : 'ফলাফল লোড করতে নেটওয়ার্ক সমস্যা হয়েছে');
    } finally {
      setLoadingResultId('');
    }
  };

  const filterContests = (list, search, level, type) => {
    const q = search.trim().toLowerCase();
    return list.filter((c) => {
      const matchesSearch = !q || c.name.toLowerCase().includes(q);
      const matchesLevel = level === 'all' || c.level === level;
      const matchesType = type === 'all' || c.questionType === type;
      return matchesSearch && matchesLevel && matchesType;
    });
  };

  const hasUpcomingFilters = Boolean(upcomingSearch.trim() || upcomingLevelFilter !== 'all' || upcomingTypeFilter !== 'all');
  const hasPastFilters = Boolean(pastSearch.trim() || pastLevelFilter !== 'all' || pastTypeFilter !== 'all');

  const sortedUpcoming = useMemo(
    () => filterContests(currentOrUpcoming, upcomingSearch, upcomingLevelFilter, upcomingTypeFilter),
    [currentOrUpcoming, upcomingSearch, upcomingLevelFilter, upcomingTypeFilter]
  );

  const sortedPast = useMemo(() => {
    const filtered = filterContests(past, pastSearch, pastLevelFilter, pastTypeFilter);
    return [...filtered].sort((a, b) => getStartMs(b) - getStartMs(a));
  }, [past, pastSearch, pastLevelFilter, pastTypeFilter]);

  const renderSpotlightAction = (contest, timeInfo) => {
    if (timeInfo.status === 'running') {
      if (contest.hasParticipated) {
        return (
          <span className="ct-state ct-state--done">
            <LuCheck size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>{language === 'en' ? 'Participated' : 'অংশগ্রহণ করেছেন'}</span>
          </span>
        );
      }
      if (contest.hasRegistered) {
        const label = language === 'en' ? 'Enter live contest' : 'লাইভ কনটেস্টে প্রবেশ করুন';
        return (
          <button
            type="button"
            className="ct-btn ct-btn--primary"
            aria-label={`${label} — ${contest.name}`}
            onPointerEnter={() => preloadYoloProctorModel().catch(() => {})}
            onFocus={() => preloadYoloProctorModel().catch(() => {})}
            onClick={() => handleParticipate(contest._id)}
          >
            <span>{label}</span>
            <LuArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        );
      }
      return (
        <span className="ct-state ct-state--missed">
          <LuBan size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{language === 'en' ? 'Not registered' : 'নিবন্ধিত নয়'}</span>
        </span>
      );
    }

    if (contest.hasRegistered) {
      return (
        <span className="ct-state ct-state--registered">
          <LuCheck size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{language === 'en' ? 'Seat confirmed' : 'আসন নিশ্চিত'}</span>
        </span>
      );
    }

    const isBusy = registeringContestId === contest._id;
    const label = language === 'en' ? 'Register now' : 'এখনই নিবন্ধন করুন';
    return (
      <button
        type="button"
        className="ct-btn ct-btn--primary"
        aria-label={`${label} — ${contest.name}`}
        onClick={() => openRegistrationModal(contest)}
        disabled={isBusy}
      >
        <span>{isBusy ? (language === 'en' ? 'Registering…' : 'নিবন্ধন হচ্ছে…') : label}</span>
        {!isBusy && <LuArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />}
      </button>
    );
  };

  const renderSpotlightCard = () => {
    if (contestsLoading) {
      return (
        <div className="ct-spotlight" data-ns-card="">
          <TableLoadingSkeleton
            rows={2}
            label={language === 'en' ? 'Loading featured contest' : 'নির্বাচিত কনটেস্ট লোড হচ্ছে'}
          />
        </div>
      );
    }

    if (contestsError) {
      return (
        <div className="ct-spotlight ct-spotlight--empty" data-ns-card="" role="alert">
          <LuCircleAlert className="ct-empty__icon" size={20} strokeWidth={1.75} aria-hidden="true" />
          <div className="ct-spotlight__empty-copy">
            <strong>{language === 'en' ? 'Contest schedule unavailable' : 'কনটেস্টের সময়সূচি লোড করা যায়নি'}</strong>
            <p>{language === 'en' ? 'Check your connection and retry to see live and upcoming rounds.' : 'লাইভ ও আসন্ন কনটেস্ট দেখতে আবার চেষ্টা করুন।'}</p>
          </div>
          <button
            type="button"
            className="ct-btn ct-btn--secondary"
            aria-label={language === 'en' ? 'Retry loading featured contest' : 'নির্বাচিত কনটেস্ট আবার লোড করুন'}
            onClick={handleRetryContests}
          >
            <LuRotateCw size={15} strokeWidth={1.75} aria-hidden="true" />
            <span>{language === 'en' ? 'Retry' : 'আবার চেষ্টা করুন'}</span>
          </button>
        </div>
      );
    }

    if (!highlightContest) {
      return (
        <div className="ct-spotlight ct-spotlight--empty" data-ns-card="">
          <div className="ct-spotlight__empty-icon" aria-hidden="true">
            <LuClipboardCheck size={22} strokeWidth={1.75} />
          </div>
          <div className="ct-spotlight__empty-copy">
            <span className="ct-eyebrow">{language === 'en' ? 'Exam hall' : 'পরীক্ষার হল'}</span>
            <strong>
              {language === 'en' ? 'No live or upcoming rounds scheduled' : 'এই মুহূর্তে কোনো লাইভ বা আসন্ন কনটেস্ট নেই'}
            </strong>
            <p>
              {language === 'en'
                ? 'Stay sharp with a timed mock test or revisit past contest papers below.'
                : 'নিচে বিগত কনটেস্টের প্রশ্ন অনুশীলন করুন অথবা একটি সময়ভিত্তিক মক টেস্ট দিন।'}
            </p>
          </div>
          <Link to="/mock-test" className="ct-btn ct-btn--primary">
            <span>{language === 'en' ? 'Start a mock test' : 'মক টেস্ট দিন'}</span>
            <LuArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </Link>
        </div>
      );
    }

    const timeInfo = getContestTimeInfo(highlightContest, now, language);
    const scope = getScopeSummary(highlightContest);
    const isRunning = timeInfo.status === 'running';

    return (
      <article
        className={`ct-spotlight ct-spotlight--${timeInfo.status}`}
        data-ns-card=""
        aria-label={language === 'en' ? 'Featured contest' : 'নির্বাচিত কনটেস্ট'}
      >
        <div className="ct-spotlight__top">
          <span className={`ct-status-pill ct-status-pill--${timeInfo.status}`}>
            <span className="ct-status__dot" aria-hidden="true" />
            <span>
              {isRunning
                ? (language === 'en' ? 'Live in progress' : 'এখন চলছে')
                : (language === 'en' ? 'Next up' : 'পরবর্তী কনটেস্ট')}
            </span>
          </span>
          <span className="ct-spotlight__scope-chip">{scope.secondary}</span>
        </div>

        <div className="ct-spotlight__body">
          <div className="ct-spotlight__info">
            <p className="ct-spotlight__title">{highlightContest.name}</p>
            <p className="ct-spotlight__sub">{scope.primary}</p>

            <div className="ct-spotlight__meta">
              <span className="ct-meta-item">
                <LuCalendar size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>{formatDate(highlightContest.date)} · {formatStartTime(highlightContest.startTime)}</span>
              </span>
              <span className="ct-meta-item">
                <LuClock size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>{formatDuration(highlightContest.duration)}</span>
              </span>
              {highlightContest.creator?.name && (
                <span className="ct-meta-item">
                  <LuUser size={14} strokeWidth={1.75} aria-hidden="true" />
                  <span>{highlightContest.creator.name}</span>
                </span>
              )}
            </div>
          </div>

          <div className="ct-spotlight__rail">
            <div className="ct-spotlight__clock">
              <span className="ct-muted-text">{timeInfo.countdownLabel}</span>
              <span className={`ct-spotlight__digits ct-countdown__time--${timeInfo.status}`}>
                {timeInfo.countdownText}
              </span>
            </div>
            {renderSpotlightAction(highlightContest, timeInfo)}
          </div>
        </div>
      </article>
    );
  };

  const renderActionButton = (contest, timeInfo) => {
    if (timeInfo.status === 'ended') {
      if (contest.hasParticipated) {
        const isLoading = loadingResultId === contest._id;
        const label = language === 'en' ? 'View result' : 'ফলাফল দেখুন';
        return (
          <button
            type="button"
            className="ct-btn ct-btn--secondary"
            aria-label={`${label} — ${contest.name}`}
            disabled={isLoading}
            onClick={() => handleViewResult(contest)}
          >
            <span>{isLoading ? (language === 'en' ? 'Loading…' : 'লোড হচ্ছে…') : label}</span>
            {!isLoading && <LuArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />}
          </button>
        );
      }
      const label = language === 'en' ? 'Practice' : 'অনুশীলন';
      return (
        <button
          type="button"
          className="ct-btn ct-btn--ghost"
          aria-label={`${label} — ${contest.name}`}
          onClick={() => handleParticipate(contest._id, true)}
        >
          <span>{label}</span>
          <LuArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
        </button>
      );
    }

    if (timeInfo.status === 'running') {
      if (contest.hasParticipated) {
        return (
          <span className="ct-state ct-state--done">
            <LuCheck size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>{language === 'en' ? 'Participated' : 'অংশগ্রহণ করেছেন'}</span>
          </span>
        );
      }
      if (contest.hasRegistered) {
        const label = language === 'en' ? 'Enter contest' : 'অংশ নিন';
        return (
          <button
            type="button"
            className="ct-btn ct-btn--primary"
            aria-label={`${label} — ${contest.name}`}
            onPointerEnter={() => preloadYoloProctorModel().catch(() => {})}
            onFocus={() => preloadYoloProctorModel().catch(() => {})}
            onClick={() => handleParticipate(contest._id)}
          >
            <span>{label}</span>
            <LuArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
          </button>
        );
      }
      return (
        <span className="ct-state ct-state--missed">
          <LuBan size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{language === 'en' ? 'Not registered' : 'নিবন্ধিত নয়'}</span>
        </span>
      );
    }

    if (contest.hasRegistered) {
      return (
        <span className="ct-state ct-state--registered">
          <LuCheck size={16} strokeWidth={1.75} aria-hidden="true" />
          <span>{language === 'en' ? 'Registered' : 'নিবন্ধিত'}</span>
        </span>
      );
    }

    const isRegistrationOpen = timeInfo.startDate
      ? (timeInfo.startDate.getTime() - now.getTime() > 0)
      : false;

    if (isRegistrationOpen) {
      const isBusy = registeringContestId === contest._id;
      const label = language === 'en' ? 'Register' : 'নিবন্ধন করুন';
      return (
        <button
          type="button"
          className="ct-btn ct-btn--secondary"
          aria-label={`${label} — ${contest.name}`}
          onClick={() => openRegistrationModal(contest)}
          disabled={isBusy}
        >
          <span>{isBusy ? (language === 'en' ? 'Registering…' : 'নিবন্ধন হচ্ছে…') : label}</span>
          {!isBusy && <LuArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />}
        </button>
      );
    }

    return (
      <span className="ct-state ct-state--closed">
        <LuClock size={16} strokeWidth={1.75} aria-hidden="true" />
        <span>{language === 'en' ? 'Registration closed' : 'নিবন্ধন বন্ধ'}</span>
      </span>
    );
  };

  const renderContestTable = ({
    contestList,
    emptyMsg,
    isPast = false,
    captionText = '',
    hasFilters = false,
    onResetFilters
  }) => {
    if (contestsLoading) {
      return (
        <TableLoadingSkeleton
          rows={3}
          label={language === 'en' ? 'Loading contests' : 'কনটেস্ট লোড হচ্ছে'}
        />
      );
    }

    if (contestsError) {
      return (
        <div className="ct-empty" role="alert">
          <LuCircleAlert className="ct-empty__icon" size={16} strokeWidth={1.75} aria-hidden="true" />
          <p>{language === 'en' ? 'Could not load contests' : 'কনটেস্ট লোড করা যায়নি'}</p>
          <button
            type="button"
            className="ct-btn ct-btn--secondary"
            aria-label={language === 'en' ? 'Retry loading contests' : 'কনটেস্ট আবার লোড করুন'}
            onClick={handleRetryContests}
          >
            <LuRotateCw size={16} strokeWidth={1.75} aria-hidden="true" />
            <span>{language === 'en' ? 'Retry' : 'আবার চেষ্টা করুন'}</span>
          </button>
        </div>
      );
    }

    if (contestList.length === 0) {
      return (
        <div className="ct-empty">
          <LuCalendar className="ct-empty__icon" size={16} strokeWidth={1.75} aria-hidden="true" />
          <p>
            {hasFilters
              ? (language === 'en' ? 'No contests match these filters' : 'এই ফিল্টারে কোনো কনটেস্ট পাওয়া যায়নি')
              : emptyMsg}
          </p>
          {hasFilters && onResetFilters ? (
            <button type="button" className="ct-btn ct-btn--secondary" onClick={onResetFilters}>
              {language === 'en' ? 'Reset filters' : 'ফিল্টার রিসেট করুন'}
            </button>
          ) : !isPast ? (
            <Link to="/mock-test" className="ct-btn ct-btn--secondary">
              <span>{language === 'en' ? 'Try a mock test' : 'মক টেস্ট দিন'}</span>
              <LuArrowRight size={16} strokeWidth={1.75} aria-hidden="true" />
            </Link>
          ) : null}
        </div>
      );
    }

    const cols = {
      contest: language === 'en' ? 'Contest' : 'কনটেস্ট',
      scope: language === 'en' ? 'Scope' : 'বিষয় ও ধরন',
      schedule: language === 'en' ? 'Schedule' : 'সময়সূচি',
      host: language === 'en' ? 'Host' : 'আয়োজক',
      countdown: isPast
        ? (language === 'en' ? 'Status' : 'অবস্থা')
        : (language === 'en' ? 'Countdown' : 'বাকি সময়'),
      action: language === 'en' ? 'Action' : 'অ্যাকশন'
    };

    return (
      <div className="ct-table-wrap" tabIndex={0} role="region" aria-label={captionText}>
        <table className="ct-table">
          <caption className="ct-sr-only">{captionText}</caption>
          <thead>
            <tr>
              <th scope="col">{cols.contest}</th>
              <th scope="col">{cols.scope}</th>
              <th scope="col">{cols.schedule}</th>
              <th scope="col">{cols.host}</th>
              <th scope="col" className="ct-num-col">{cols.countdown}</th>
              <th scope="col" className="ct-action-col">{cols.action}</th>
            </tr>
          </thead>
          <tbody>
            {contestList.map((contest) => {
              const timeInfo = getContestTimeInfo(contest, now, language);
              const scope = getScopeSummary(contest);

              return (
                <tr
                  key={contest._id}
                  className={`ct-row ct-row--${timeInfo.status}`}
                >
                  <th
                    scope="row"
                    tabIndex={-1}
                    ref={(el) => {
                      if (el) rowHeadingRefs.current.set(contest._id, el);
                      else rowHeadingRefs.current.delete(contest._id);
                    }}
                    className="ct-cell-title"
                    data-label={cols.contest}
                  >
                    <div className="ct-title-block">
                      <span className="ct-contest-name">{contest.name}</span>
                      <span className={`ct-status ct-status--${timeInfo.status}`}>
                        <span className="ct-status__dot" aria-hidden="true" />
                        <span>{timeInfo.badgeText}</span>
                      </span>
                    </div>
                  </th>

                  <td data-label={cols.scope}>
                    <div className="ct-stack">
                      <span className="ct-primary-text">{scope.primary}</span>
                      <span className="ct-muted-text">{scope.secondary}</span>
                    </div>
                  </td>

                  <td data-label={cols.schedule}>
                    <div className="ct-stack">
                      <span className="ct-primary-text">{formatDate(contest.date)}</span>
                      <span className="ct-muted-text">
                        {formatStartTime(contest.startTime)} · {formatDuration(contest.duration)}
                      </span>
                    </div>
                  </td>

                  <td data-label={cols.host}>
                    <span className="ct-secondary-text">
                      {contest.creator?.name || '—'}
                    </span>
                  </td>

                  <td className="ct-num-col" data-label={cols.countdown}>
                    {timeInfo.status === 'ended' ? (
                      <span className="ct-muted-text">{timeInfo.countdownText}</span>
                    ) : (
                      <div className="ct-countdown">
                        <span className="ct-muted-text">{timeInfo.countdownLabel}</span>
                        <span className={`ct-countdown__time ct-countdown__time--${timeInfo.status}`}>
                          {timeInfo.countdownText}
                        </span>
                      </div>
                    )}
                  </td>

                  <td className="ct-action-col" data-label={cols.action}>
                    {renderActionButton(contest, timeInfo)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    );
  };

  const countText = (n) => (
    language === 'en'
      ? `${numberFormat.format(n)} ${n === 1 ? 'contest' : 'contests'}`
      : `${numberFormat.format(n)}টি কনটেস্ট`
  );

  return (
    <div className="contests-page">
      <Sidebar activeTab={activeTab} user={user} />

      <main className="contests-content">
        <div className="ct-shell">
          <a href={`#${pageId}-heading`} className="ct-skip">
            {language === 'en' ? 'Skip to contests' : 'কনটেস্টে যান'}
          </a>

          <section className="ct-overview" aria-label={language === 'en' ? 'Contest arena overview' : 'কনটেস্ট সারসংক্ষেপ'}>
            <header className="ct-page-header">
              <div className="ct-page-header__copy">
                <h1 id={`${pageId}-heading`} tabIndex={-1}>
                  {language === 'en' ? 'Contests' : 'কনটেস্টসমূহ'}
                </h1>
                <p>
                  {language === 'en'
                    ? 'Timed HSC and admission exams with live standings and Elo ratings'
                    : 'লাইভ র‍্যাংকিং ও ইলো রেটিংসহ সময়ভিত্তিক HSC ও ভর্তি পরীক্ষা'}
                </p>
              </div>

              <div className="ct-page-header__actions">
                <Link to="/mock-test" className="ct-btn ct-btn--secondary">
                  <LuClipboardCheck size={16} strokeWidth={1.75} aria-hidden="true" />
                  <span>{language === 'en' ? 'Warm up with mock test' : 'মক টেস্টে অনুশীলন'}</span>
                </Link>
              </div>
            </header>

            <ContestKpiStrip
              language={language}
              contestsLoading={contestsLoading}
              lbLoading={lbLoading}
              liveCount={liveCount}
              scheduledCount={currentOrUpcoming.length}
              registeredCount={registeredCount}
              participatedCount={participatedCount}
              lbMe={lbMe}
            />

            <div className="ct-hero-bento">
              {renderSpotlightCard()}
              <TopStandingsCard
                language={language}
                lbBy={lbBy}
                lbRows={lbRows}
                lbMe={lbMe}
                lbLoading={lbLoading}
                lbError={lbError}
                leaderboardHref={`#${pageId}-leaderboard`}
                onRetry={handleRetryLeaderboard}
              />
            </div>
          </section>

          {/* ── 1. Live & upcoming contests ── */}
          <section className="ct-section" aria-labelledby={`${pageId}-upcoming`}>
            <div className="ct-section-head">
              <div>
                <h2 id={`${pageId}-upcoming`}>
                  {language === 'en' ? 'Live and upcoming' : 'চলমান ও আসন্ন'}
                </h2>
                <p>
                  {language === 'en'
                    ? 'Register before start time or enter a live exam'
                    : 'শুরুর আগে নিবন্ধন করুন অথবা চলমান পরীক্ষায় অংশ নিন'}
                </p>
              </div>
              <span className="ct-count">{countText(sortedUpcoming.length)}</span>
            </div>

            <div className="ct-panel" data-ns-card="">
              <ContestFilterBar
                idPrefix={`${pageId}-up`}
                searchQuery={upcomingSearch}
                setSearchQuery={setUpcomingSearch}
                levelFilter={upcomingLevelFilter}
                setLevelFilter={setUpcomingLevelFilter}
                typeFilter={upcomingTypeFilter}
                setTypeFilter={setUpcomingTypeFilter}
                language={language}
              />

              {renderContestTable({
                contestList: sortedUpcoming,
                emptyMsg: language === 'en'
                  ? 'No live or upcoming contests scheduled right now'
                  : 'এই মুহূর্তে কোনো চলমান বা আসন্ন কনটেস্ট নেই',
                isPast: false,
                captionText: language === 'en' ? 'Live and upcoming contests' : 'চলমান ও আসন্ন কনটেস্টসমূহ',
                hasFilters: hasUpcomingFilters,
                onResetFilters: () => {
                  setUpcomingSearch('');
                  setUpcomingLevelFilter('all');
                  setUpcomingTypeFilter('all');
                }
              })}
            </div>
          </section>

          {/* ── 2. Global leaderboard ── */}
          <GlobalLeaderboardSection
            headingId={`${pageId}-leaderboard`}
            language={language}
            lbBy={lbBy}
            lbRows={lbRows}
            lbMe={lbMe}
            lbLoading={lbLoading}
            lbError={lbError}
            onMetricChange={handleLeaderboardMetric}
            onRetry={handleRetryLeaderboard}
          />

          {/* ── 3. Past contests ── */}
          <section className="ct-section ct-section--archive" aria-labelledby={`${pageId}-past`}>
            <div className="ct-section-head">
              <div>
                <h2 id={`${pageId}-past`}>
                  {language === 'en' ? 'Past contests' : 'বিগত কনটেস্ট'}
                </h2>
                <p>
                  {language === 'en'
                    ? 'Review results or practice past papers'
                    : 'আগের ফলাফল দেখুন অথবা বিগত প্রশ্ন দিয়ে অনুশীলন করুন'}
                </p>
              </div>
              <span className="ct-count">{countText(sortedPast.length)}</span>
            </div>

            <div className="ct-panel" data-ns-card="">
              <ContestFilterBar
                idPrefix={`${pageId}-past`}
                searchQuery={pastSearch}
                setSearchQuery={setPastSearch}
                levelFilter={pastLevelFilter}
                setLevelFilter={setPastLevelFilter}
                typeFilter={pastTypeFilter}
                setTypeFilter={setPastTypeFilter}
                language={language}
              />

              {renderContestTable({
                contestList: sortedPast,
                emptyMsg: language === 'en'
                  ? 'No past contests to display yet'
                  : 'এখনো কোনো বিগত কনটেস্ট নেই',
                isPast: true,
                captionText: language === 'en' ? 'Past contests' : 'বিগত কনটেস্টসমূহ',
                hasFilters: hasPastFilters,
                onResetFilters: () => {
                  setPastSearch('');
                  setPastLevelFilter('all');
                  setPastTypeFilter('all');
                }
              })}
            </div>
          </section>
        </div>
      </main>

      {/* ── Result Sheet Modal (Native <dialog>) ── */}
      {showResultModal && selectedResult && (
        <ModalDialog
          className="ct-dialog"
          aria-labelledby={`${pageId}-result-title`}
          onClose={() => {
            setShowResultModal(false);
            setNow(new Date());
          }}
        >
          <div className="ct-dialog__head">
            <div className="ct-dialog__titles">
              <h2 id={`${pageId}-result-title`}>
                {language === 'en' ? 'Contest result' : 'কনটেস্টের ফলাফল'}
              </h2>
              {resultContestName && <p className="ct-dialog__sub">{resultContestName}</p>}
            </div>
            <button
              type="button"
              className="ct-dialog__close"
              data-initial-focus=""
              aria-label={language === 'en' ? 'Close' : 'বন্ধ করুন'}
              onClick={() => {
                setShowResultModal(false);
                setNow(new Date());
              }}
            >
              <LuX size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          {selectedResult.userResult?.isDisqualified ? (
            <div className="ct-disqualified" role="alert">
              <LuCircleAlert className="ct-disqualified__icon" size={16} strokeWidth={1.75} aria-hidden="true" />
              <div>
                <h3>{language === 'en' ? 'Disqualified' : 'অযোগ্য ঘোষিত'}</h3>
                <p>
                  {language === 'en'
                    ? `Disqualified from this contest: ${selectedResult.userResult.disqualificationReason}`
                    : `এই কনটেস্ট থেকে অযোগ্য ঘোষণা করা হয়েছে: ${selectedResult.userResult.disqualificationReason}`}
                </p>
              </div>
            </div>
          ) : (
            <dl className="ct-result-grid">
              <div className="ct-result-cell">
                <dt>{language === 'en' ? 'Marks obtained' : 'প্রাপ্ত নম্বর'}</dt>
                <dd>
                  {selectedResult.userResult
                    ? `${numberFormat.format(selectedResult.userResult.score)} / ${numberFormat.format(selectedResult.userResult.totalQuestions)}`
                    : '—'}
                </dd>
              </div>
              <div className="ct-result-cell">
                <dt>{language === 'en' ? 'Percentage' : 'শতকরা হার'}</dt>
                <dd>
                  {selectedResult.userResult ? `${selectedResult.userResult.percentage}%` : '—'}
                </dd>
              </div>
              <div className="ct-result-cell">
                <dt>{language === 'en' ? 'Rank' : 'র‍্যাংক'}</dt>
                <dd>
                  {selectedResult.userResult ? `#${numberFormat.format(selectedResult.userResult.rank)}` : '—'}
                </dd>
              </div>
              <div className="ct-result-cell">
                <dt>{language === 'en' ? 'Time taken' : 'ব্যয়িত সময়'}</dt>
                <dd>
                  {selectedResult.userResult
                    ? (() => {
                        const totalSec = Math.max(0, Math.round(Number(selectedResult.userResult.timeTakenSeconds) || 0));
                        return `${Math.floor(totalSec / 60)}m ${totalSec % 60}s`;
                      })()
                    : '—'}
                </dd>
              </div>
              <div className="ct-result-cell">
                <dt>{language === 'en' ? 'Points earned' : 'অর্জিত পয়েন্ট'}</dt>
                <dd>
                  {selectedResult.userResult
                    ? numberFormat.format(selectedResult.userResult.pointsEarned ?? selectedResult.userResult.livePoints ?? 0)
                    : '—'}
                </dd>
              </div>
              {selectedResult.userResult?.ratingDelta !== null && selectedResult.userResult?.ratingDelta !== undefined && (
                <div className="ct-result-cell">
                  <dt>{language === 'en' ? 'Rating change' : 'রেটিং পরিবর্তন'}</dt>
                  <dd
                    className="ct-delta"
                    data-sign={Math.sign(selectedResult.userResult.ratingDelta)}
                  >
                    {signedFormat.format(selectedResult.userResult.ratingDelta)}
                    {selectedResult.userResult.newRating !== null && selectedResult.userResult.newRating !== undefined
                      ? ` (${numberFormat.format(selectedResult.userResult.newRating)})`
                      : ''}
                  </dd>
                </div>
              )}
            </dl>
          )}

          <div className="ct-top3">
            <h3>{language === 'en' ? 'Top three' : 'শীর্ষ তিন'}</h3>
            <ol className="ct-top3__list">
              {[
                ['1', selectedResult.leaderboard?.first],
                ['2', selectedResult.leaderboard?.second],
                ['3', selectedResult.leaderboard?.third]
              ].map(([pos, name]) => (
                <li key={pos} className="ct-top3__row">
                  <span className="ct-rank" data-top={pos}>{pos}</span>
                  <span className="ct-primary-text">{name || '—'}</span>
                </li>
              ))}
            </ol>
          </div>
        </ModalDialog>
      )}

      {/* ── Registration Modal (Native <dialog>) ── */}
      {showRegModal && (
        <ModalDialog
          className="ct-dialog"
          aria-labelledby={`${pageId}-reg-title`}
          onClose={closeRegistrationModal}
        >
          <div className="ct-dialog__head">
            <div className="ct-dialog__titles">
              <h2 id={`${pageId}-reg-title`}>
                {language === 'en' ? 'Contest registration' : 'কনটেস্ট নিবন্ধন'}
              </h2>
              {regContest?.name && <p className="ct-dialog__sub">{regContest.name}</p>}
            </div>
            <button
              type="button"
              className="ct-dialog__close"
              aria-label={language === 'en' ? 'Close' : 'বন্ধ করুন'}
              onClick={closeRegistrationModal}
            >
              <LuX size={16} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>

          <form onSubmit={handleConfirmRegistration} className="ct-form" noValidate>
            <div className="ct-field">
              <label htmlFor={`${pageId}-reg-name`}>
                {language === 'en' ? 'Full name' : 'পূর্ণ নাম'}
              </label>
              <input
                id={`${pageId}-reg-name`}
                type="text"
                data-initial-focus=""
                autoComplete="name"
                placeholder={language === 'en' ? 'Rafiq Ahmed' : 'রফিক আহমেদ'}
                value={regName}
                aria-invalid={Boolean(regTouched.name && regErrors.name)}
                aria-describedby={regTouched.name && regErrors.name ? `${pageId}-reg-name-err` : undefined}
                onBlur={() => setRegTouched((prev) => ({ ...prev, name: true }))}
                onChange={(e) => setRegName(e.target.value)}
                required
              />
              {regTouched.name && regErrors.name && (
                <p id={`${pageId}-reg-name-err`} className="ct-field__error" role="alert">
                  {regErrors.name}
                </p>
              )}
            </div>

            <div className="ct-field">
              <label htmlFor={`${pageId}-reg-email`}>
                {language === 'en' ? 'Email address' : 'ইমেইল ঠিকানা'}
              </label>
              <input
                id={`${pageId}-reg-email`}
                type="email"
                autoComplete="email"
                value={regEmail}
                disabled
              />
            </div>

            <div className="ct-field">
              <label htmlFor={`${pageId}-reg-phone`}>
                {language === 'en' ? 'Phone number' : 'ফোন নম্বর'}
              </label>
              <input
                id={`${pageId}-reg-phone`}
                type="tel"
                autoComplete="tel"
                placeholder="017XX-XXXXXX"
                value={regPhone}
                aria-invalid={Boolean(regTouched.phone && regErrors.phone)}
                aria-describedby={regTouched.phone && regErrors.phone ? `${pageId}-reg-phone-err` : undefined}
                onBlur={() => setRegTouched((prev) => ({ ...prev, phone: true }))}
                onChange={(e) => setRegPhone(e.target.value)}
                required
              />
              {regTouched.phone && regErrors.phone && (
                <p id={`${pageId}-reg-phone-err`} className="ct-field__error" role="alert">
                  {regErrors.phone}
                </p>
              )}
            </div>

            <div className="ct-field">
              <label htmlFor={`${pageId}-reg-college`}>
                {language === 'en' ? 'College or institution' : 'কলেজ বা শিক্ষা প্রতিষ্ঠান'}
              </label>
              <input
                id={`${pageId}-reg-college`}
                type="text"
                autoComplete="organization"
                placeholder={language === 'en' ? 'Notre Dame College' : 'নটর ডেম কলেজ'}
                value={regCollege}
                aria-invalid={Boolean(regTouched.college && regErrors.college)}
                aria-describedby={regTouched.college && regErrors.college ? `${pageId}-reg-college-err` : undefined}
                onBlur={() => setRegTouched((prev) => ({ ...prev, college: true }))}
                onChange={(e) => setRegCollege(e.target.value)}
                required
              />
              {regTouched.college && regErrors.college && (
                <p id={`${pageId}-reg-college-err`} className="ct-field__error" role="alert">
                  {regErrors.college}
                </p>
              )}
            </div>

            <div className="ct-field">
              <label htmlFor={`${pageId}-reg-batch`}>
                {language === 'en' ? 'HSC batch' : 'HSC ব্যাচ'}
              </label>
              <select
                id={`${pageId}-reg-batch`}
                value={regHscBatch}
                aria-invalid={Boolean(regTouched.hscBatch && regErrors.hscBatch)}
                aria-describedby={regTouched.hscBatch && regErrors.hscBatch ? `${pageId}-reg-batch-err` : undefined}
                onBlur={() => setRegTouched((prev) => ({ ...prev, hscBatch: true }))}
                onChange={(e) => setRegHscBatch(e.target.value)}
                required
              >
                <option value="">{language === 'en' ? 'Select batch' : 'ব্যাচ নির্বাচন করুন'}</option>
                {batchOptions.map((batch) => (
                  <option key={batch} value={batch}>{batch}</option>
                ))}
              </select>
              {regTouched.hscBatch && regErrors.hscBatch && (
                <p id={`${pageId}-reg-batch-err`} className="ct-field__error" role="alert">
                  {regErrors.hscBatch}
                </p>
              )}
            </div>

            <div className="ct-form__actions">
              <button
                type="button"
                className="ct-btn ct-btn--secondary"
                onClick={closeRegistrationModal}
              >
                {language === 'en' ? 'Cancel' : 'বাতিল'}
              </button>
              <button
                type="submit"
                className="ct-btn ct-btn--primary"
                disabled={registeringContestId !== ''}
              >
                {registeringContestId !== ''
                  ? (language === 'en' ? 'Registering…' : 'নিবন্ধন হচ্ছে…')
                  : (language === 'en' ? 'Confirm registration' : 'নিবন্ধন নিশ্চিত করুন')}
              </button>
            </div>
          </form>
        </ModalDialog>
      )}
    </div>
  );
}
