/**
 * Shared presentation helpers for the mentor command center. Keeps the health
 * thresholds, relative-time formatting, and initials logic in one place so the
 * roster cards, command bar, and dossier drawer stay visually consistent.
 */

// Accuracy thresholds drive the green/amber/red health chips on roster cards.
export function getHealthStatus(accuracy, lang = 'en') {
  const value = Number(accuracy) || 0;
  const bn = lang === 'bn';
  if (value >= 75) return { tone: 'strong', label: bn ? 'সেরা পারফর্মার' : 'Top performer' };
  if (value >= 60) return { tone: 'steady', label: bn ? 'ঠিক পথে' : 'On track' };
  return { tone: 'risk', label: bn ? 'নজর দরকার' : 'Needs attention' };
}

export function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return 'S';
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase();
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase();
}

export function formatRelativeTime(value, lang = 'en') {
  const bn = lang === 'bn';
  if (!value) return bn ? 'এখনো কোনো কার্যক্রম নেই' : 'No activity yet';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return bn ? 'এখনো কোনো কার্যক্রম নেই' : 'No activity yet';

  const diffMs = Date.now() - then;
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return bn ? 'এইমাত্র' : 'Just now';
  if (minutes < 60) return bn ? `${minutes} মিনিট আগে` : `${minutes} min ago`;

  const hours = Math.round(minutes / 60);
  if (hours < 24) return bn ? `${hours} ঘণ্টা আগে` : `${hours} hr${hours === 1 ? '' : 's'} ago`;

  const days = Math.round(hours / 24);
  if (days < 30) return bn ? `${days} দিন আগে` : `${days} day${days === 1 ? '' : 's'} ago`;

  const months = Math.round(days / 30);
  if (months < 12) return bn ? `${months} মাস আগে` : `${months} mo${months === 1 ? '' : 's'} ago`;

  return bn ? `${Math.round(months / 12)} বছর আগে` : `${Math.round(months / 12)} yr ago`;
}

export function formatDate(value, lang = 'en') {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString(lang === 'bn' ? 'bn-BD-u-nu-latn' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatDateTime(value, lang = 'en') {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(lang === 'bn' ? 'bn-BD-u-nu-latn' : 'en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
}

export function formatDuration(totalSeconds) {
  const seconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (!seconds) return '—';
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins < 60) return `${mins}m ${secs}s`;
  const hours = Math.floor(mins / 60);
  return `${hours}h ${mins % 60}m`;
}

// Direction of the last-vs-first delta in a trajectory series.
export function getTrend(series = []) {
  if (!Array.isArray(series) || series.length < 2) return { direction: 'flat', delta: 0 };
  const delta = Math.round(series[series.length - 1] - series[0]);
  if (delta > 2) return { direction: 'up', delta };
  if (delta < -2) return { direction: 'down', delta };
  return { direction: 'flat', delta };
}

/* ---------------------------------------------------------------------------
   Presentation normalisers added for the command-center rebuild.
   -------------------------------------------------------------------------- */

/**
 * Names arrive from the database exactly as the student typed them, so the same
 * person renders as "ISHRAK HOWLADER" in one row and "Ishrak Howlader" in the
 * next. Title-case any all-caps latin run and leave every other script alone —
 * Bengali is caseless, so `\p{Lu}` never matches and the string passes through
 * untouched.
 */
export function formatDisplayName(value, lang = 'en') {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ');
  if (!name) return lang === 'bn' ? 'নামহীন শিক্ষার্থী' : 'Unnamed student';

  const fixPart = (part) => {
    if (part.length < 2) return part;
    const hasUpper = /\p{Lu}/u.test(part);
    const hasLower = /\p{Ll}/u.test(part);
    if (!hasUpper || hasLower) return part;
    return part.charAt(0) + part.slice(1).toLowerCase();
  };

  return name
    .split(' ')
    .map((word) => word.split(/([-'’.])/).map((part) => (/^[-'’.]$/.test(part) ? part : fixPart(part))).join(''))
    .join(' ');
}

/**
 * Deterministic avatar colours so a student without a photo keeps the same
 * letter tile everywhere. Every pair clears 4.5:1 ink-on-fill.
 */
const AVATAR_PALETTE = [
  { fill: '#FDE7DA', ink: '#8A4622' },
  { fill: '#E4EEF8', ink: '#1F5B8F' },
  { fill: '#E7F4EE', ink: '#1B6B45' },
  { fill: '#F1E9F7', ink: '#6B3E96' },
  { fill: '#FBEBD7', ink: '#8A5A00' },
  { fill: '#E9EDF0', ink: '#3E4A54' }
];

export function getAvatarPalette(name = '') {
  const key = String(name);
  let hash = 0;
  for (let index = 0; index < key.length; index += 1) {
    hash = (hash * 31 + key.charCodeAt(index)) >>> 0;
  }
  return AVATAR_PALETTE[hash % AVATAR_PALETTE.length];
}

/**
 * The single status a roster row is allowed to advertise. Ordered by what the
 * mentor needs to act on first, so "needs attention" is never masked by the
 * softer "active today". Colour is always paired with the label text.
 */
export function getRosterStatus(entry, lang = 'en') {
  const analytics = entry?.analytics || {};
  const attempts = analytics.totalAttempts || 0;
  const hasSignal = Boolean(entry?.lastActivityAt) || attempts > 0;
  const bn = lang === 'bn';

  if (!hasSignal) return { id: 'nodata', label: bn ? 'তথ্য নেই' : 'No data', tone: 'neutral' };
  if ((Number(analytics.averageAccuracy) || 0) < 60) {
    return { id: 'attention', label: bn ? 'নজর দরকার' : 'Needs attention', tone: 'danger' };
  }
  if (entry?.activeRecently) return { id: 'active', label: bn ? 'আজ সক্রিয়' : 'Active today', tone: 'info' };
  return { id: 'ontrack', label: bn ? 'ঠিক পথে' : 'On track', tone: 'success' };
}

/** "12 Aug" — the compact form used in card fallbacks. */
export function formatDayMonth(value, lang = 'en') {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString(lang === 'bn' ? 'bn-BD-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short' });
}

/** Metadata line shared by roster cards, table rows and the dossier header. */
export function buildStudentMeta(student = {}, lang = 'en') {
  return [
    student.collegeName,
    student.hscBatch ? (lang === 'bn' ? `এইচএসসি ${student.hscBatch}` : `HSC ${student.hscBatch}`) : '',
    student.stream
  ].filter(Boolean).join(' · ');
}
