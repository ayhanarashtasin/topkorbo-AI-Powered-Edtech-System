/**
 * Takes people to the field a failed check is about. The page renders the message under the
 * field and its aria-invalid / aria-describedby (see hooks/useFieldErrors), so call this after
 * those are in the DOM (flushSync) and the field is read out with its message.
 */
export function focusInvalidField(target) {
  const el = typeof target === 'string' ? document.getElementById(target) : target;
  if (!el) return;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  el.focus({ preventScroll: true });
}
