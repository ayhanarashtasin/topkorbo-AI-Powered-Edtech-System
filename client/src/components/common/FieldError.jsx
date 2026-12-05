/** The message under a field that failed a check; renders nothing when there is none. */
export default function FieldError({ id, children }) {
  if (!children) return null;
  return (
    <p className="tp-field-error" id={id}>
      {children}
    </p>
  );
}
