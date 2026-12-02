import { useId, useState } from 'react';
import toast from 'react-hot-toast';
import forumApi from '../../services/forumApi';
import ModalDialog from '../common/ModalDialog';

const REASONS = [
  { value: 'spam', label: 'Spam or self-promotion' },
  { value: 'harassment', label: 'Harassment or bullying' },
  { value: 'hate', label: 'Hate speech' },
  { value: 'nudity', label: 'Nudity or sexual content' },
  { value: 'misinformation', label: 'Misinformation' },
  { value: 'cheating', label: 'Cheating or exam malpractice' },
  { value: 'other', label: 'Something else' }
];

export default function ReportModal({ targetType, target, open, onClose, returnFocusRef }) {
  const id = useId();
  const [reason, setReason] = useState('spam');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  async function submit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await forumApi.report({ targetType, target, reason, description });
      toast.success('Report submitted. Our moderators will review it shortly.');
      setReason('spam');
      setDescription('');
      onClose();
    } catch (e) {
      setError(e.message || 'Could not submit report. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog className="forum-modal" aria-labelledby={`${id}-title`} onClose={onClose} returnFocusRef={returnFocusRef}>
      <form onSubmit={submit}>
        <h3 id={`${id}-title`}>Report this {targetType}</h3>
        <p className="forum-muted" style={{ marginTop: -4, marginBottom: 14, fontSize: '0.88rem' }}>
          We only show reports to our moderation team.
        </p>
        <div className="forum-modal__field">
          <label htmlFor={`${id}-reason`}>Reason</label>
          <select id={`${id}-reason`} data-initial-focus value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
        </div>
        <div className="forum-modal__field">
          <label htmlFor={`${id}-desc`}>Details (optional)</label>
          <textarea
            id={`${id}-desc`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add any context that might help our moderators…"
            maxLength={1000}
          />
        </div>
        {error ? <p className="forum-error" role="alert">{error}</p> : null}
        <div className="forum-modal__actions">
          <button type="button" className="forum-btn" onClick={onClose}>Cancel</button>
          <button
            type="submit"
            className="forum-btn forum-btn--danger"
            disabled={submitting}
          >
            {submitting ? 'Sending…' : 'Submit report'}
          </button>
        </div>
      </form>
    </ModalDialog>
  );
}
