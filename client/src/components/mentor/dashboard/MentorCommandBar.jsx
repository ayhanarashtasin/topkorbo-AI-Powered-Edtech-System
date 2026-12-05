import { useEffect, useId, useRef, useState } from 'react';
import { LuVideo, LuMegaphone, LuX } from 'react-icons/lu';
import FileAttachmentPicker from '../../common/FileAttachmentPicker';
import { useLanguage } from '../../../hooks/useLanguage';

/**
 * MentorCommandBar — a single 52px title row with the two primary actions, and
 * a compact metrics strip underneath. Roster capacity is folded into the
 * "Students" metric as an inline bar rather than a section of its own, and the
 * announcement composer opens as a popover so it never pushes the roster down.
 *
 * `mentorName` is still accepted from the dashboard but no longer rendered —
 * the "Welcome back, X" hero it fed cost ~400px to say something the mentor
 * already knows.
 */
export default function MentorCommandBar({
  overview,
  capacity,
  pendingCount,
  onLaunchLiveClass,
  onPostAnnouncement
}) {
  const { language } = useLanguage();
  const L = (enText, bnText) => (language === 'en' ? enText : bnText);
  const [showComposer, setShowComposer] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [sending, setSending] = useState(false);

  const composerId = useId();
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const textareaRef = useRef(null);

  const totalStudents = overview.totalStudents || 0;
  const capacityValue = capacity || 30;
  const capacityPercent = Math.min(100, Math.round((totalStudents / capacityValue) * 100));

  // Dismiss the popover on Escape or an outside click, and hand focus back to
  // the trigger so keyboard users are not dropped at the top of the document.
  useEffect(() => {
    if (!showComposer) return undefined;

    textareaRef.current?.focus();

    const close = () => {
      setShowComposer(false);
      triggerRef.current?.focus();
    };
    const handleKey = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
      }
    };
    const handlePointer = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) setShowComposer(false);
    };

    document.addEventListener('keydown', handleKey, true);
    document.addEventListener('mousedown', handlePointer);
    return () => {
      document.removeEventListener('keydown', handleKey, true);
      document.removeEventListener('mousedown', handlePointer);
    };
  }, [showComposer]);

  const handleSend = async () => {
    const message = announcement.trim();
    if ((!message && !attachments.length) || sending) return;
    setSending(true);
    try {
      const ok = await onPostAnnouncement(message || L('(Attached file)', '(সংযুক্ত ফাইল)'), attachments);
      if (ok) {
        setAnnouncement('');
        setAttachments([]);
        setShowComposer(false);
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <header className="tp-head">
        <div className="tp-head__copy">
          <h1 className="tp-head__title">{L('Your class', 'আপনার ক্লাস')}</h1>
          <p className="tp-head__sub">{L('Join requests, weak chapters and progress for the students you mentor', 'আপনার শিক্ষার্থীদের যোগদানের অনুরোধ, দুর্বল অধ্যায় ও অগ্রগতি')}</p>
        </div>

        <div className="tp-head__actions mc-header__actions" ref={wrapperRef}>
          <button type="button" className="tp-btn tp-btn--secondary" onClick={onLaunchLiveClass}>
            <LuVideo size={16} aria-hidden="true" />
            {L('Live classes', 'লাইভ ক্লাস')}
          </button>
          <button
            type="button"
            className="tp-btn tp-btn--primary"
            ref={triggerRef}
            aria-expanded={showComposer}
            aria-controls={composerId}
            onClick={() => setShowComposer((prev) => !prev)}
          >
            <LuMegaphone size={16} aria-hidden="true" />
            {L('Post announcement', 'ঘোষণা দিন')}
          </button>

          {showComposer && (
            <div className="mc-announce" id={composerId}>
              <div className="mc-announce__head">
                <span className="mc-announce__title">
                  {L(`Broadcast to ${totalStudents} connected student${totalStudents === 1 ? '' : 's'}`, `${totalStudents} জন যুক্ত শিক্ষার্থীকে পাঠান`)}
                </span>
                <button
                  type="button"
                  className="mc-icon-btn"
                  onClick={() => { setShowComposer(false); triggerRef.current?.focus(); }}
                  aria-label={L('Close announcement composer', 'ঘোষণা লেখা বন্ধ করুন')}
                >
                  <LuX size={16} aria-hidden="true" />
                </button>
              </div>
              <textarea
                ref={textareaRef}
                className="mc-field"
                value={announcement}
                onChange={(event) => setAnnouncement(event.target.value.slice(0, 500))}
                placeholder={L('Doubt-solving session on calculus, Saturday 8 PM', 'ক্যালকুলাসের প্রশ্নোত্তর সেশন, শনিবার রাত 8টা')}
                rows={4}
                maxLength={500}
                aria-label={L('Announcement message', 'ঘোষণার বার্তা')}
              />

              <FileAttachmentPicker
                attachments={attachments}
                onChange={setAttachments}
                disabled={sending}
                label={L('Attach PDF or image', 'PDF বা ছবি যুক্ত করুন')}
              />

              <div className="mc-announce__footer">
                <span className="mc-count">{announcement.length}/500</span>
                <button
                  type="button"
                  className="tp-btn tp-btn--primary tp-btn--sm"
                  disabled={(!announcement.trim() && !attachments.length) || sending}
                  onClick={handleSend}
                >
                  {sending ? L('Sending…', 'পাঠানো হচ্ছে…') : L('Send announcement', 'ঘোষণা পাঠান')}
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <div className="tp-stats">
        <div className="tp-stat" data-ns-kpi>
          <span className="tp-stat__label">{L('Students', 'শিক্ষার্থী')}</span>
          <span className="tp-stat__value">
            {totalStudents}<small>/{capacityValue}</small>
          </span>
          <span className="tp-meter" aria-hidden="true">
            <i style={{ width: `${Math.max(2, capacityPercent)}%` }} />
          </span>
          <span className="tp-stat__sub">{L(`${capacityPercent}% of seats filled`, `${capacityPercent}% আসন পূর্ণ`)}</span>
        </div>

        <div className="tp-stat" data-ns-kpi>
          <span className="tp-stat__label">{L('Join requests', 'যোগদানের অনুরোধ')}</span>
          <span className="tp-stat__value">{pendingCount}</span>
          <span className={`tp-stat__sub${pendingCount > 0 ? ' tp-stat__sub--attention' : ''}`}>
            {pendingCount > 0 ? L('Waiting for your reply', 'আপনার উত্তরের অপেক্ষায়') : L('All answered', 'সব উত্তর দেওয়া হয়েছে')}
          </span>
        </div>

        <div className="tp-stat" data-ns-kpi>
          <span className="tp-stat__label">{L('Average mock score', 'গড় মক স্কোর')}</span>
          <span className="tp-stat__value">{overview.averageStudentScore || 0}</span>
          <span className="tp-stat__sub">
            {overview.totalAttempts ? L(`Across ${overview.totalAttempts} attempts`, `${overview.totalAttempts}টি চেষ্টায়`) : L('No attempts yet', 'এখনো কোনো চেষ্টা নেই')}
          </span>
        </div>

        <div className="tp-stat" data-ns-kpi>
          <span className="tp-stat__label">{L('Active in the last 48 hours', 'গত 48 ঘণ্টায় সক্রিয়')}</span>
          <span className="tp-stat__value">{overview.activeRate ?? 0}<small>%</small></span>
          <span className="tp-stat__sub">
            {L(`${overview.activeStudents48h || 0} of ${totalStudents} students`, `${totalStudents} জনের মধ্যে ${overview.activeStudents48h || 0} জন`)}
          </span>
        </div>
      </div>
    </>
  );
}
