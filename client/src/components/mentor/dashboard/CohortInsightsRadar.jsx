/**
 * CohortInsightsRadar — the hardest topics across the cohort as a ranked
 * horizontal bar list (topic, accuracy, bar, volume). Not a radar chart, and
 * not a 150px dashed box: with no data the module removes itself entirely and
 * comes back once students have logged enough practice to rank anything.
 */
export default function CohortInsightsRadar({ weakSpots = [] }) {
  if (!weakSpots.length) return null;

  return (
    <section className="mc-section" aria-labelledby="mc-weakspots-label">
      <div className="mc-section__head">
        <h2 className="mc-section__title" id="mc-weakspots-label">Weakest chapters</h2>
        <span className="mc-section__rule" />
        <span className="mc-section__aside">Accuracy across your students, lowest first</span>
      </div>

      <div className="mc-bar-list">
        {weakSpots.map((spot) => {
          const accuracy = Math.round(spot.accuracy);
          const tone = accuracy < 50 ? 'is-danger' : accuracy < 70 ? 'is-warn' : 'is-success';
          const topic = spot.chapter || spot.subject;
          // The bar is the accuracy itself on a 0–100 scale, so a 41% chapter
          // reads shorter than a 52% one.
          const width = Math.min(100, Math.max(4, accuracy));

          return (
            <div className="mc-bar-row" key={spot.label}>
              <div className="mc-bar-row__label">
                <span className="mc-bar-row__topic" title={topic}>{topic}</span>
                <span className="mc-bar-row__sub" title={spot.label}>
                  {spot.chapter ? `${spot.subject} · ` : ''}{spot.total} questions answered
                </span>
              </div>
              <div className="mc-bar" aria-hidden="true">
                <i style={{ width: `${width}%` }} />
              </div>
              <span className={`mc-bar-row__value ${tone}`}>{accuracy}%</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}
