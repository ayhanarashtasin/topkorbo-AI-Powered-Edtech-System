import { useRef, useState } from 'react';
import { HiPaperClip, HiX, HiOutlineDocumentText, HiOutlinePhotograph } from 'react-icons/hi';
import { uploadClassAttachment } from '../../services/mentorApi';
import { useLanguage } from '../../hooks/useLanguage';

const MAX_FILE_MB = 25;
const MAX_FILE_BYTES = MAX_FILE_MB * 1024 * 1024;

// Mirrors the server allowlist exactly. SVG is excluded on purpose: it executes
// script when opened directly, and the CDN that serves attachments does not
// carry the sandbox CSP that protects locally-served uploads.
const ACCEPTED_TYPES = 'image/png,image/jpeg,image/webp,application/pdf,.png,.jpg,.jpeg,.webp,.pdf';

function formatSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function FileAttachmentPicker({
  attachments = [],
  onChange,
  onUploadingChange,
  disabled = false,
  maxFiles = 5,
  label
}) {
  const { language } = useLanguage();
  const L = (enText, bnText) => (language === 'en' ? enText : bnText);
  const buttonLabel = label ?? L('Attach PDF or image', 'PDF বা ছবি যুক্ত করুন');
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [feedback, setFeedback] = useState('');

  const handleFileSelect = async (event) => {
    const files = event.target.files;
    if (!files || !files.length) return;

    if (attachments.length + files.length > maxFiles) {
      setFeedback(L(`You can attach at most ${maxFiles} files.`, `সর্বোচ্চ ${maxFiles}টি ফাইল যুক্ত করা যাবে।`));
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setUploading(true);
    onUploadingChange?.(true);
    const chosen = Array.from(files);
    setFeedback(chosen.length > 1
      ? L(`Uploading ${chosen.length} files…`, `${chosen.length}টি ফাইল আপলোড হচ্ছে…`)
      : L('Uploading attachment…', 'ফাইল আপলোড হচ্ছে…'));

    // Each file is isolated. Previously one rejection aborted the whole batch,
    // discarding uploads that had already succeeded server-side: the user saw
    // an error and nothing attached, while the files sat orphaned on disk.
    const uploadedList = [];
    const outcomes = [];

    for (const file of chosen) {
      if (file.size > MAX_FILE_BYTES) {
        outcomes.push(L(`${file.name} exceeds ${MAX_FILE_MB} MB.`, `${file.name} ${MAX_FILE_MB} MB-এর বেশি।`));
        continue;
      }
      try {
        const attachment = await uploadClassAttachment(file);
        if (!attachment?.url) throw new Error(L('Could not be saved.', 'সংরক্ষণ করা যায়নি।'));
        uploadedList.push(attachment);
        outcomes.push(L(`${file.name} attached.`, `${file.name} যুক্ত হয়েছে।`));
      } catch (err) {
        outcomes.push(L(
          `${file.name} failed to upload. ${err.message || 'Try again.'}`,
          `${file.name} আপলোড হয়নি। ${err.message || 'আবার চেষ্টা করুন।'}`
        ));
      }
    }

    // Keep whatever made it through, then say plainly what did not.
    if (uploadedList.length > 0) {
      onChange([...attachments, ...uploadedList]);
    }

    setFeedback(outcomes.join(' '));

    setUploading(false);
    onUploadingChange?.(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleRemove = (index) => {
    const next = attachments.filter((_, i) => i !== index);
    onChange(next);
  };

  return (
    <div className="mc-attachment-picker">
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileSelect}
        accept={ACCEPTED_TYPES}
        multiple
        style={{ display: 'none' }}
        disabled={disabled || uploading || attachments.length >= maxFiles}
      />

      <div className="mc-attachment-picker__controls">
        <button
          type="button"
          className="mc-attachment-btn"
          disabled={disabled || uploading || attachments.length >= maxFiles}
          onClick={() => fileInputRef.current?.click()}
          title={L('Upload PDF or image', 'PDF বা ছবি আপলোড করুন')}
        >
          <HiPaperClip size={16} aria-hidden="true" />
          <span>{uploading ? L('Uploading…', 'আপলোড হচ্ছে…') : buttonLabel}</span>
        </button>
        {attachments.length > 0 && (
          <span className="mc-attachment-picker__count">
            {attachments.length}/{maxFiles} {L('attached', 'যুক্ত')}
          </span>
        )}
      </div>

      <p className="mc-note-line" role="status">{feedback}</p>

      {attachments.length > 0 && (
        <div className="mc-attachment-chips">
          {attachments.map((att, idx) => {
            const isPdf = att.fileType === 'pdf' || att.name?.toLowerCase().endsWith('.pdf');

            return (
              <div className="mc-attachment-chip" key={att.url || idx}>
                {isPdf ? (
                  <HiOutlineDocumentText className="mc-attachment-chip__icon mc-attachment-chip__icon--pdf" size={16} />
                ) : (
                  <HiOutlinePhotograph className="mc-attachment-chip__icon mc-attachment-chip__icon--img" size={16} />
                )}
                <span className="mc-attachment-chip__name" title={att.name}>
                  {att.name || (isPdf ? 'Document.pdf' : L('Image', 'ছবি'))}
                </span>
                {att.size ? (
                  <span className="mc-attachment-chip__size">({formatSize(att.size)})</span>
                ) : null}
                {!disabled && (
                  <button
                    type="button"
                    className="mc-attachment-chip__remove"
                    onClick={() => handleRemove(idx)}
                  disabled={uploading}
                    title={L('Remove attachment', 'ফাইল সরান')}
                  aria-label={L(`Remove ${att.name || 'attachment'}`, `${att.name || 'ফাইল'} সরান`)}
                  >
                    <HiX size={12} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
