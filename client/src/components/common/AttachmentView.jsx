import { useState } from 'react';
import { HiOutlineDocumentText, HiExternalLink, HiX, HiOutlineBan } from 'react-icons/hi';
import ModalDialog from './ModalDialog';
import { useLanguage } from '../../hooks/useLanguage';

/**
 * Renders the files attached to an announcement, an assignment or a hand-in.
 *
 * Attachment metadata is now validated server-side before it is stored, but this
 * component is the last thing standing between a stored URL and the reader's
 * browser — and records written before that validation existed are still in the
 * database. So every URL is re-checked here too: a `javascript:` href would be an
 * XSS on click, and an arbitrary remote `<img src>` is a tracking pixel that
 * fires on render and hands the viewer's IP to whoever wrote the record.
 */

const CLOUDINARY_HOST = 'res.cloudinary.com';
const LOCAL_PREFIX = '/uploads/class/';

function isSafeAttachmentUrl(url) {
  if (typeof url !== 'string' || !url) return false;

  // Same-origin upload path. Reject any traversal or protocol-relative trick.
  if (url.startsWith(LOCAL_PREFIX)) return !url.includes('..');
  if (url.startsWith('//')) return false;

  try {
    const parsed = new URL(url, window.location.origin);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return false;
    if (parsed.origin === window.location.origin) return parsed.pathname.startsWith(LOCAL_PREFIX);
    return parsed.protocol === 'https:' && parsed.hostname === CLOUDINARY_HOST;
  } catch {
    return false;
  }
}

function formatSize(bytes) {
  if (!bytes) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AttachmentView({ attachments = [], title }) {
  const { language } = useLanguage();
  const L = (enText, bnText) => (language === 'en' ? enText : bnText);
  const heading = title === undefined ? L('Attachments', 'সংযুক্ত ফাইল') : title;
  const [activeImage, setActiveImage] = useState(null);

  if (!attachments || !attachments.length) return null;

  return (
    <div className="mc-attachments-view">
      {heading && <span className="mc-attachments-view__title">{heading} ({attachments.length}):</span>}

      <div className="mc-attachments-grid">
        {attachments.map((att, idx) => {
          const safe = isSafeAttachmentUrl(att.url);
          const isPdf = att.fileType === 'pdf' || att.name?.toLowerCase().endsWith('.pdf');

          // A record that predates server-side validation, or one that was
          // tampered with. Show that something is there, but never link to it.
          if (!safe) {
            return (
              <div
                key={att.url || idx}
                className="mc-att-card mc-att-card--blocked"
                title={L('This attachment was not stored by TopKorbo and has been blocked.', 'এই ফাইলটি TopKorbo-তে সংরক্ষিত হয়নি, তাই আটকে দেওয়া হয়েছে।')}
              >
                <div className="mc-att-card__icon">
                  <HiOutlineBan size={22} aria-hidden="true" />
                </div>
                <div className="mc-att-card__details">
                  <strong className="mc-att-card__name">{L('Blocked attachment', 'আটকানো ফাইল')}</strong>
                  <span className="mc-att-card__size">{L('Untrusted source', 'অবিশ্বস্ত উৎস')}</span>
                </div>
              </div>
            );
          }

          if (isPdf) {
            return (
              <a
                key={att.url || idx}
                href={att.url}
                target="_blank"
                rel="noopener noreferrer"
                referrerPolicy="no-referrer"
                className="mc-att-card mc-att-card--pdf"
                title={L(`Open ${att.name || 'PDF document'}`, `${att.name || 'PDF ফাইল'} খুলুন`)}
              >
                <div className="mc-att-card__icon">
                  <HiOutlineDocumentText size={22} aria-hidden="true" />
                  <span className="mc-att-card__badge">PDF</span>
                </div>
                <div className="mc-att-card__details">
                  <strong className="mc-att-card__name" title={att.name}>{att.name || 'Document.pdf'}</strong>
                  {att.size ? <span className="mc-att-card__size">{formatSize(att.size)}</span> : null}
                </div>
                <HiExternalLink className="mc-att-card__ext" size={16} aria-hidden="true" />
              </a>
            );
          }

          return (
            <button
              type="button"
              key={att.url || idx}
              className="mc-att-card mc-att-card--img"
              onClick={() => setActiveImage(att)}
              aria-label={L(`View image ${att.name || 'attachment'}`, `ছবি দেখুন: ${att.name || 'ফাইল'}`)}
            >
              <div className="mc-att-card__thumb-wrap">
                <img
                  src={att.url}
                  alt={att.name || L('Attachment', 'সংযুক্ত ফাইল')}
                  className="mc-att-card__thumb"
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                />
              </div>
              <div className="mc-att-card__details">
                <strong className="mc-att-card__name" title={att.name}>{att.name || L('Image', 'ছবি')}</strong>
                {att.size ? <span className="mc-att-card__size">{formatSize(att.size)}</span> : null}
              </div>
            </button>
          );
        })}
      </div>

      {/* Image Preview Lightbox Modal */}
      {activeImage && (
        <ModalDialog
          className="mc-lightbox-dialog"
          aria-label={activeImage.name || L('Image preview', 'ছবির প্রিভিউ')}
          onClose={() => setActiveImage(null)}
        >
          <div className="mc-lightbox-content">
            <div className="mc-lightbox-header">
              <span className="mc-lightbox-name">{activeImage.name || L('Image preview', 'ছবির প্রিভিউ')}</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <a
                  href={activeImage.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  referrerPolicy="no-referrer"
                  className="mc-btn mc-btn--sm"
                  title={L('Open original in new tab', 'মূল ফাইল নতুন ট্যাবে খুলুন')}
                >
                  <HiExternalLink size={14} aria-hidden="true" /> {L('Open original', 'মূল ফাইল খুলুন')}
                </a>
                <button
                  type="button"
                  data-initial-focus
                  className="mc-icon-btn"
                  onClick={() => setActiveImage(null)}
                  aria-label={L('Close image preview', 'ছবির প্রিভিউ বন্ধ করুন')}
                >
                  <HiX size={18} aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="mc-lightbox-body">
              <img
                src={activeImage.url}
                alt={activeImage.name || L('Preview', 'প্রিভিউ')}
                className="mc-lightbox-img"
                referrerPolicy="no-referrer"
              />
            </div>
          </div>
        </ModalDialog>
      )}
    </div>
  );
}
