import { useEffect, useId, useRef, useState } from 'react';
import { LuVideo, LuMegaphone, LuX } from 'react-icons/lu';
import FileAttachmentPicker from '../../common/FileAttachmentPicker';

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
      const ok = await onPostAnnouncement(message || '(Attached file)', attachments);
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
          <h1 className="tp-head__title">Your class</h1>
          <p className="tp-head__sub">Join requests, weak chapters and progress for the students you mentor</p>
        </div>

        <div className="tp-head__actions mc-header__actions" ref={wrapperRef}>
          <button type="button" className="tp-btn tp-btn--secondary" onClick={onLaunchLiveClass}>
            <LuVideo size={16} aria-hidden="true" />
            Live classes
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
            Post announcement
          </button>

          {showComposer && (
            <div className="mc-announce" id={composerId}>
              <div className="mc-announce__head">
                <span className="mc-announce__title">
                  Broadcast to {totalStudents} connected student{totalStudents === 1 ? '' : 's'}
                </span>
                <button
                  type="button"
                  className="mc-icon-btn"
                  onClick={() => { setShowComposer(false); triggerRef.current?.focus(); }}
                  aria-label="Close announcement composer"
                >
                  <LuX size={16} aria-hidden="true" />
                </button>
              </div>
              <textarea
                ref={textareaRef}
                className="mc-field"
                value={announcement}
                onChange={(event) => setAnnouncement(event.target.value.slice(0, 500))}
                placeholder="Doubt-solving session on calculus, Saturday 8 PM"
                rows={4}
                maxLength={500}
                aria-label="Announcement message"
              />

              <FileAttachmentPicker
                attachments={attachments}
                onChange={setAttachments}
                disabled={sending}
                label="Attach PDF or image"
              />

              <div className="mc-announce__footer">
                <span className="mc-count">{announcement.length}/500</span>
                <button
                  type="button"
                  className="tp-btn tp-btn--primary tp-btn--sm"
                  disabled={(!announcement.trim() && !attachments.length) || sending}
                  onClick={handleSend}
                >
                  {sending ? 'Sending…' : 'Send announcement'}
                </button>
              </div>
            </div>
          )}
        </div>
      </header>

      <div className="tp-stats">
        <div className="tp-stat" data-ns-kpi>
          <span className="tp-stat__label">Students</span>
          <span className="tp-stat__value">
            {totalStudents}<small>/{capacityValue}</small>
          </span>
          <span className="tp-meter" aria-hidden="true">
            <i style={{ width: `${Math.max(2, capacityPercent)}%` }} />
          </span>
          <span className="tp-stat__sub">{capacityPercent}% of seats filled</span>
        </div>

        <div className="tp-stat" data-ns-kpi>
          <span className="tp-stat__label">Join requests</span>
          <span className="tp-stat__value">{pendingCount}</span>
          <span className={`tp-stat__sub${pendingCount > 0 ? ' tp-stat__sub--attention' : ''}`}>
            {pendingCount > 0 ? 'Waiting for your reply' : 'All answered'}
          </span>
        </div>

        <div className="tp-stat" data-ns-kpi>
          <span className="tp-stat__label">Average mock score</span>
          <span className="tp-stat__value">{overview.averageStudentScore || 0}</span>
          <span className="tp-stat__sub">
            {overview.totalAttempts ? `Across ${overview.totalAttempts} attempts` : 'No attempts yet'}
          </span>
        </div>

        <div className="tp-stat" data-ns-kpi>
          <span className="tp-stat__label">Active in the last 48 hours</span>
          <span className="tp-stat__value">{overview.activeRate ?? 0}<small>%</small></span>
          <span className="tp-stat__sub">
            {overview.activeStudents48h || 0} of {totalStudents} students
          </span>
        </div>
      </div>
    </>
  );
}
