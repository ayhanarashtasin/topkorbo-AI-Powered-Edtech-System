/**
 * Takes people to the field a failed check is about, so the error sits next to the problem
 * (HIG writing.md). The field is marked aria-invalid until it is edited.
 */
export function focusInvalidField(target) {
  const el = typeof target === 'string' ? document.getElementById(target) : target;
  if (!el) return;
  el.setAttribute('aria-invalid', 'true');
  const clear = () => el.removeAttribute('aria-invalid');
  el.addEventListener('input', clear, { once: true });
  el.addEventListener('change', clear, { once: true });
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
  el.focus({ preventScroll: true });
}
