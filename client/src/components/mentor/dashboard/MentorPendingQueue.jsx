import { useState } from 'react';
import { LuCheck, LuX, LuEye } from 'react-icons/lu';
import StudentAvatar from './StudentAvatar';
import { formatDisplayName, formatRelativeTime, buildStudentMeta } from './mentorDashboardUtils';
import { useLanguage } from '../../../hooks/useLanguage';

const COLLAPSE_THRESHOLD = 3;

/**
 * MentorPendingQueue — a compact strip directly under the metrics. One row per
 * application: who, where from, what they want, and the three actions. Above
 * three applications it collapses to the first three with a "show all" toggle;
 * at zero it renders nothing at all rather than an empty-state box.
 */
export default function MentorPendingQueue({ requests, respondingRequestId, onRespond, acceptingAll = false, onAcceptAll }) {
  const { language } = useLanguage();
  const L = (enText, bnText) => (language === 'en' ? enText : bnText);
  const [expandedId, setExpandedId] = useState('');
  const [showAll, setShowAll] = useState(false);

  if (!requests.length) return null;

  const isCollapsible = requests.length > COLLAPSE_THRESHOLD;
  const visible = isCollapsible && !showAll ? requests.slice(0, COLLAPSE_THRESHOLD) : requests;

  return (
    <section className="mc-pending" aria-labelledby="mc-pending-label">
      <div className="mc-pending__bar">
        <h2 className="mc-pending__label" id="mc-pending-label">{L('Join requests', 'যোগদানের অনুরোধ')}</h2>
        <span className="mc-pending__count">{requests.length}</span>
        {onAcceptAll && requests.length > 1 && (
          <button
            type="button"
            className="mc-btn mc-btn--sm mc-pending__accept-all"
            disabled={acceptingAll || Boolean(respondingRequestId)}
            onClick={() => onAcceptAll(requests.map((request) => request._id))}
          >
            <LuCheck size={14} aria-hidden="true" />
            {acceptingAll ? L('Accepting…', 'গ্রহণ করা হচ্ছে…') : L(`Accept all ${requests.length}`, `সব ${requests.length}টি গ্রহণ করুন`)}
          </button>
        )}
        {isCollapsible && (
          <button
            type="button"
            className="mc-btn mc-btn--sm mc-pending__toggle"
            onClick={() => setShowAll((prev) => !prev)}
          >
            {showAll ? L('Show first 3', 'প্রথম ৩টি দেখুন') : L(`Show all ${requests.length}`, `সব ${requests.length}টি দেখুন`)}
          </button>
        )}
      </div>

      {visible.map((request) => {
        const student = request.student;
        const name = formatDisplayName(student.name, language);
        const meta = buildStudentMeta(student, language);
        const goals = (student.aspirations || []).join(', ');
        const isBusy = acceptingAll || respondingRequestId === request._id;
        const isExpanded = expandedId === request._id;
        const peekId = `mc-peek-${request._id}`;

        return (
          <article key={request._id}>
            <div className="mc-pending__row">
              <StudentAvatar name={student.name} src={student.avatar} size="sm" />

              <div className="mc-pending__identity">
                <span className="mc-pending__name" title={name}>{name}</span>
                {meta && <span className="mc-pending__meta" title={meta}>{meta}</span>}
                {goals && <span className="mc-pending__goal" title={goals}>{L('Goal', 'লক্ষ্য')}: {goals}</span>}
                <span className="mc-pending__meta">{formatRelativeTime(request.requestedAt, language)}</span>
              </div>

              <div className="mc-pending__actions">
                <button
                  type="button"
                  className="mc-icon-btn"
                  aria-expanded={isExpanded}
                  aria-controls={peekId}
                  onClick={() => setExpandedId(isExpanded ? '' : request._id)}
                  title={L(`View ${name}'s details`, `${name}-এর বিস্তারিত দেখুন`)}
                >
                  <LuEye size={15} aria-hidden="true" />
                  <span className="mc-sr">{L(`View ${name}'s details`, `${name}-এর বিস্তারিত দেখুন`)}</span>
                </button>
                <button
                  type="button"
                  className="mc-btn mc-btn--sm mc-btn--accept"
                  disabled={isBusy}
                  onClick={() => onRespond(request._id, 'accepted')}
                >
                  <LuCheck size={14} aria-hidden="true" />
                  {L('Accept', 'গ্রহণ করুন')}
                </button>
                <button
                  type="button"
                  className="mc-btn mc-btn--sm mc-btn--decline"
                  disabled={isBusy}
                  onClick={() => onRespond(request._id, 'declined')}
                >
                  <LuX size={14} aria-hidden="true" />
                  {L('Decline', 'প্রত্যাখ্যান')}
                </button>
              </div>
            </div>

            {isExpanded && (
              <div className="mc-pending__peek" id={peekId}>
                <dl className="mc-peek-grid">
                  <div><dt>{L('Email', 'ইমেইল')}</dt><dd>{student.email || '—'}</dd></div>
                  <div><dt>{L('Stream', 'বিভাগ')}</dt><dd>{student.stream || '—'}</dd></div>
                  <div><dt>{L('Status', 'অবস্থা')}</dt><dd>{student.academicStatus || '—'}</dd></div>
                  <div><dt>{L('Target', 'লক্ষ্য')}</dt><dd>{goals || '—'}</dd></div>
                </dl>
              </div>
            )}
          </article>
        );
      })}
    </section>
  );
}
