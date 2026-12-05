import { useEffect, useMemo, useState } from 'react';
import { LuSearch, LuLayoutGrid, LuList, LuArrowRight, LuInbox } from 'react-icons/lu';
import Sparkline from './Sparkline';
import StudentAvatar from './StudentAvatar';
import {
  getRosterStatus,
  getHealthStatus,
  formatDisplayName,
  formatRelativeTime,
  formatDayMonth,
  buildStudentMeta
} from './mentorDashboardUtils';
import { useLanguage } from '../../../hooks/useLanguage';

const FILTERS = [
  { id: 'all', label: 'All', labelBn: 'সব' },
  { id: 'attention', label: 'Needs attention', labelBn: 'নজর দরকার' },
  { id: 'active', label: 'Active today', labelBn: 'আজ সক্রিয়' },
  { id: 'top', label: 'Top scorers', labelBn: 'সেরা স্কোরার' }
];

const SORTS = [
  { id: 'recent', label: 'Recent activity', labelBn: 'সাম্প্রতিক কার্যক্রম' },
  { id: 'accuracy', label: 'Accuracy', labelBn: 'নির্ভুলতা' },
  { id: 'name', label: 'Name', labelBn: 'নাম' }
];

const VIEW_STORAGE_KEY = 'topkorbo_mentor_roster_view';

function readStoredView() {
  try {
    const stored = localStorage.getItem(VIEW_STORAGE_KEY);
    return stored === 'table' || stored === 'grid' ? stored : 'grid';
  } catch {
    return 'grid';
  }
}

// The original filter predicates, lifted out verbatim so the chip counts and the
// visible list can never disagree about what a filter means.
function matchesFilter(entry, filter) {
  const accuracy = entry.analytics?.averageAccuracy || 0;
  if (filter === 'attention' && accuracy >= 60) return false;
  if (filter === 'active' && !entry.activeRecently) return false;
  if (filter === 'top' && accuracy < 75) return false;
  return true;
}

function matchesQuery(entry, query) {
  if (!query) return true;
  const haystack = `${entry.student.name} ${entry.student.collegeName || ''} ${entry.student.stream || ''}`.toLowerCase();
  return haystack.includes(query);
}

/** Last-activity line: a real sparkline when there is a series, plain text otherwise. */
function ActivityCell({ entry, tone }) {
  const { language } = useLanguage();
  const L = (enText, bnText) => (language === 'en' ? enText : bnText);
  const hasSeries = Array.isArray(entry.trajectory) && entry.trajectory.length >= 2;

  if (entry.lastActivityAt) {
    const label = entry.lastActivitySummary
      ? `${entry.lastActivitySummary} · ${formatRelativeTime(entry.lastActivityAt, language)}`
      : formatRelativeTime(entry.lastActivityAt, language);
    return (
      <>
        {hasSeries && <Sparkline data={entry.trajectory} tone={tone} width={56} height={18} />}
        <span title={label}>{label}</span>
      </>
    );
  }

  const joined = formatDayMonth(entry.connectedAt, language);
  return <span>{L('No practice yet', 'এখনো অনুশীলন নেই')}{joined ? L(` · joined ${joined}`, ` · যোগ দিয়েছে ${joined}`) : ''}</span>;
}

export default function MentorStudentRoster({ students, onOpenDossier }) {
  const { language } = useLanguage();
  const L = (enText, bnText) => (language === 'en' ? enText : bnText);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('recent');
  const [view, setView] = useState(readStoredView);

  useEffect(() => {
    try {
      localStorage.setItem(VIEW_STORAGE_KEY, view);
    } catch {
      // Private-mode browsers reject writes; the session default is fine.
    }
  }, [view]);

  const query = search.trim().toLowerCase();

  const visibleStudents = useMemo(() => {
    const filtered = students.filter((entry) => matchesFilter(entry, filter) && matchesQuery(entry, query));

    const sorted = [...filtered];
    if (sort === 'accuracy') {
      sorted.sort((a, b) => (b.analytics?.averageAccuracy || 0) - (a.analytics?.averageAccuracy || 0));
    } else if (sort === 'name') {
      sorted.sort((a, b) => a.student.name.localeCompare(b.student.name));
    } else {
      sorted.sort((a, b) => new Date(b.lastActivityAt || 0) - new Date(a.lastActivityAt || 0));
    }
    return sorted;
  }, [students, filter, query, sort]);

  const filterCounts = useMemo(() => {
    const searched = students.filter((entry) => matchesQuery(entry, query));
    return FILTERS.reduce((acc, item) => {
      acc[item.id] = searched.filter((entry) => matchesFilter(entry, item.id)).length;
      return acc;
    }, {});
  }, [students, query]);

  return (
    <section className="mc-section" aria-labelledby="mc-roster-label">
      <div className="mc-section__head">
        <h2 className="mc-section__title" id="mc-roster-label">{L('Student roster', 'শিক্ষার্থী তালিকা')}</h2>
        <span className="mc-section__rule" />
        <span className="mc-section__aside" aria-live="polite">
          {visibleStudents.length === students.length
            ? L(`${students.length} student${students.length === 1 ? '' : 's'}`, `${students.length} জন শিক্ষার্থী`)
            : L(`${visibleStudents.length} of ${students.length}`, `${students.length} জনের মধ্যে ${visibleStudents.length} জন`)}
        </span>
      </div>

      {students.length === 0 ? (
        <div className="mc-zero">
          <span className="mc-zero__title">{L('No students connected yet', 'এখনো কোনো শিক্ষার্থী যুক্ত নেই')}</span>
          <p>
            {L('Students find you through the mentor directory and send a request. Accepted students show up here with live accuracy, streak and activity signals.', 'শিক্ষার্থীরা মেন্টর তালিকা থেকে আপনাকে খুঁজে অনুরোধ পাঠায়। গ্রহণ করা শিক্ষার্থীরা নির্ভুলতা, ধারাবাহিকতা ও কার্যক্রমসহ এখানে দেখাবে।')}
          </p>
        </div>
      ) : (
        <>
          <div className="mc-toolbar">
            <div className="mc-search">
              <LuSearch size={15} aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={L('Search name, college, stream…', 'নাম, কলেজ, বিভাগ খুঁজুন…')}
                aria-label={L('Search students', 'শিক্ষার্থী খুঁজুন')}
              />
            </div>

            <div className="mc-chips" role="group" aria-label={L('Filter roster', 'তালিকা ফিল্টার করুন')}>
              {FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="mc-chip"
                  aria-pressed={filter === item.id}
                  onClick={() => setFilter(item.id)}
                >
                  {L(item.label, item.labelBn)}
                  <span className="mc-chip__n">{filterCounts[item.id] ?? 0}</span>
                </button>
              ))}
            </div>

            <span className="mc-toolbar__spacer" />

            <label className="mc-sort">
              <span>{L('Sort', 'সাজান')}</span>
              <select value={sort} onChange={(event) => setSort(event.target.value)}>
                {SORTS.map((item) => (
                  <option key={item.id} value={item.id}>{L(item.label, item.labelBn)}</option>
                ))}
              </select>
            </label>

            <div className="mc-segmented" role="group" aria-label={L('Roster layout', 'তালিকার বিন্যাস')}>
              <button
                type="button"
                aria-pressed={view === 'grid'}
                onClick={() => setView('grid')}
                title={L('Card view', 'কার্ড ভিউ')}
              >
                <LuLayoutGrid size={14} aria-hidden="true" />
                <span className="mc-sr">{L('Card view', 'কার্ড ভিউ')}</span>
              </button>
              <button
                type="button"
                aria-pressed={view === 'table'}
                onClick={() => setView('table')}
                title={L('Table view', 'টেবিল ভিউ')}
              >
                <LuList size={14} aria-hidden="true" />
                <span className="mc-sr">{L('Table view', 'টেবিল ভিউ')}</span>
              </button>
            </div>
          </div>

          {visibleStudents.length === 0 ? (
            <div className="mc-zero">
              <span className="mc-zero__title">{L('No students match these filters', 'এই ফিল্টারে কোনো শিক্ষার্থী মেলেনি')}</span>
              <button
                type="button"
                className="mc-link-btn"
                onClick={() => { setSearch(''); setFilter('all'); }}
              >
                {L('Clear search and filters', 'খোঁজ ও ফিল্টার মুছুন')}
              </button>
            </div>
          ) : view === 'table' ? (
            <RosterTable students={visibleStudents} onOpenDossier={onOpenDossier} />
          ) : (
            <RosterGrid students={visibleStudents} onOpenDossier={onOpenDossier} />
          )}
        </>
      )}
    </section>
  );
}

function RosterGrid({ students, onOpenDossier }) {
  const { language } = useLanguage();
  const L = (enText, bnText) => (language === 'en' ? enText : bnText);
  return (
    <div className="mc-roster__grid">
      {students.map((entry) => {
        const name = formatDisplayName(entry.student.name, language);
        const meta = buildStudentMeta(entry.student, language);
        const status = getRosterStatus(entry, language);
        const accuracy = entry.analytics?.averageAccuracy || 0;
        const hasAccuracy = (entry.analytics?.totalAttempts || 0) > 0;
        const tone = getHealthStatus(accuracy).tone;
        const pendingCount = entry.pendingSubmissionsCount || 0;

        return (
          <article className={`mc-card${pendingCount > 0 ? ' mc-card--has-submissions' : ''}`} key={entry.connectionId}>
            <div className="mc-card__head">
              <div className="mc-card__avatar">
                <StudentAvatar name={entry.student.name} src={entry.student.avatar} />
                {pendingCount > 0 && (
                  <span className="mc-badge-dot" aria-hidden="true">
                    {pendingCount}
                  </span>
                )}
              </div>
              <div className="mc-card__identity">
                <span className="mc-card__name" title={name}>{name}</span>
                <span className="mc-card__meta" title={meta || L('No profile details', 'প্রোফাইলের তথ্য নেই')}>
                  {meta || L('No profile details', 'প্রোফাইলের তথ্য নেই')}
                </span>
              </div>
              {pendingCount > 0 && (
                <span className="mc-submission-badge">
                  <span aria-hidden="true">
                    <LuInbox size={14} /> {L(`${pendingCount} to review`, `${pendingCount}টি পর্যালোচনা বাকি`)}
                  </span>
                  <span className="mc-sr">
                    {L(`${pendingCount} assignment${pendingCount === 1 ? '' : 's'} submitted, awaiting your review`, `${pendingCount}টি অ্যাসাইনমেন্ট জমা পড়েছে, আপনার পর্যালোচনার অপেক্ষায়`)}
                  </span>
                </span>
              )}
            </div>

            <div className="mc-card__stats">
              {hasAccuracy ? (
                <span className="mc-acc">{Math.round(accuracy)}<small>%</small></span>
              ) : (
                <span className="mc-acc mc-acc--empty" title={L('No graded attempts yet', 'এখনো কোনো মূল্যায়িত চেষ্টা নেই')}>—</span>
              )}
              <span className={`mc-status mc-status--${status.tone}`}>{status.label}</span>
            </div>

            <div className="mc-card__activity">
              <ActivityCell entry={entry} tone={tone} />
            </div>

            <div className="mc-card__foot">
              <button
                type="button"
                className={`mc-btn mc-btn--block${pendingCount > 0 ? ' mc-btn--attention' : ''}`}
                onClick={() => onOpenDossier(entry.student._id)}
              >
                {pendingCount > 0 ? L(`Review submissions (${pendingCount})`, `জমা দেওয়া কাজ দেখুন (${pendingCount})`) : L('Open dossier', 'বিস্তারিত দেখুন')}
                <LuArrowRight size={14} aria-hidden="true" />
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function RosterTable({ students, onOpenDossier }) {
  const { language } = useLanguage();
  const L = (enText, bnText) => (language === 'en' ? enText : bnText);
  return (
    <div className="mc-table-wrap">
      <table className="mc-table">
        <thead>
          <tr>
            <th scope="col">{L('Student', 'শিক্ষার্থী')}</th>
            <th scope="col">{L('College', 'কলেজ')}</th>
            <th scope="col" className="mc-table__num">{L('Accuracy', 'নির্ভুলতা')}</th>
            <th scope="col" className="mc-table__num">{L('Mocks', 'মক')}</th>
            <th scope="col">{L('Last active', 'সর্বশেষ সক্রিয়')}</th>
            <th scope="col">{L('Status', 'অবস্থা')}</th>
            <th scope="col" className="mc-table__action"><span className="mc-sr">{L('Actions', 'কাজ')}</span></th>
          </tr>
        </thead>
        <tbody>
          {students.map((entry) => {
            const name = formatDisplayName(entry.student.name, language);
            const status = getRosterStatus(entry, language);
            const attempts = entry.analytics?.totalAttempts || 0;
            const accuracy = entry.analytics?.averageAccuracy || 0;
            const college = entry.student.collegeName || '—';
            const pendingCount = entry.pendingSubmissionsCount || 0;

            return (
              <tr key={entry.connectionId} className={pendingCount > 0 ? 'mc-table-row--has-submissions' : ''}>
                <td>
                  <span className="mc-table__student">
                    <span className="mc-table__avatar">
                      <StudentAvatar name={entry.student.name} src={entry.student.avatar} size="sm" />
                      {pendingCount > 0 && (
                        <span className="mc-badge-dot mc-badge-dot--sm" aria-hidden="true">{pendingCount}</span>
                      )}
                    </span>
                    <span className="mc-table__name" title={name}>{name}</span>
                    {pendingCount > 0 && (
                      <span className="mc-submission-badge mc-submission-badge--sm">
                        <span aria-hidden="true"><LuInbox size={14} /> {pendingCount}</span>
                        <span className="mc-sr">
                          {L(`${pendingCount} submission${pendingCount === 1 ? '' : 's'} to review`, `${pendingCount}টি জমা দেওয়া কাজ পর্যালোচনা বাকি`)}
                        </span>
                      </span>
                    )}
                  </span>
                </td>
                <td>
                  <span className="mc-table__muted" title={college}>{college}</span>
                </td>
                <td className="mc-table__num">{attempts ? `${Math.round(accuracy)}%` : '—'}</td>
                <td className="mc-table__num">{attempts}</td>
                <td>
                  <span className="mc-table__muted">
                    {entry.lastActivityAt
                      ? formatRelativeTime(entry.lastActivityAt, language)
                      : L(`Joined ${formatDayMonth(entry.connectedAt, language) || '—'}`, `যোগ দিয়েছে ${formatDayMonth(entry.connectedAt, language) || '—'}`)}
                  </span>
                </td>
                <td>
                  <span className={`mc-status mc-status--${status.tone}`}>{status.label}</span>
                </td>
                <td className="mc-table__action">
                  <button
                    type="button"
                    className={`mc-btn mc-btn--sm${pendingCount > 0 ? ' mc-btn--attention' : ''}`}
                    onClick={() => onOpenDossier(entry.student._id)}
                  >
                    {pendingCount > 0 ? L(`Review (${pendingCount})`, `দেখুন (${pendingCount})`) : L('Dossier', 'বিস্তারিত')}
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
