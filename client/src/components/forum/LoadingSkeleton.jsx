// LoadingSkeleton — structured placeholders matching PostCard geometry to avoid CLS.
export default function LoadingSkeleton({ count = 3 }) {
  return (
    <div role="status" aria-label="Loading discussions">
      <span className="forum-visually-hidden">Loading discussions</span>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="forum-skeleton" aria-hidden="true">
          <div className="forum-skeleton__head">
            <span className="forum-skeleton__avatar" />
            <div className="forum-skeleton__meta">
              <div className="forum-skeleton__line short" />
              <div className="forum-skeleton__line tiny" />
            </div>
            <span className="forum-skeleton__pill" />
          </div>
          <div className="forum-skeleton__line medium" />
          <div className="forum-skeleton__line long" />
          <div className="forum-skeleton__line short" />
          <div className="forum-skeleton__actions">
            <span />
            <span />
            <span />
          </div>
        </div>
      ))}
    </div>
  );
}
