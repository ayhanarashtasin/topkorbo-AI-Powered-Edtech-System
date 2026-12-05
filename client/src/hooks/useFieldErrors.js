import { useState } from 'react';

/**
 * Inline form errors, shown under the field they are about (HIG writing.md). A failed check
 * stores a message per field key; a message shows only while that field is still invalid, so
 * it clears itself however the value gets fixed (typing, the math keyboard, the LaTeX helper).
 *
 * `invalidNow` maps each key to whether its field is invalid right now.
 */
export function useFieldErrors(invalidNow, idPrefix) {
  const [errors, setErrors] = useState({});
  const message = (key) => (errors[key] && invalidNow[key] ? errors[key] : '');
  const errorId = (key) => `${idPrefix}-${key}-error`;
  // Inputs get aria-invalid; groups (role="group") only point at their message.
  const invalidProps = (key, { group = false } = {}) => {
    if (!message(key)) return {};
    return group
      ? { 'aria-describedby': errorId(key) }
      : { 'aria-invalid': true, 'aria-describedby': errorId(key) };
  };
  return { setErrors, message, errorId, invalidProps };
}
