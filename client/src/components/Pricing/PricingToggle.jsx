import './PricingToggle.css';
import { DURATION_OPTIONS } from './PricingData';

export default function PricingToggle({ selectedDuration, onSelectDuration }) {
  return (
    <div className="pricing-toggle-container">
      {DURATION_OPTIONS.map((opt) => {
        const isSelected = selectedDuration === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={isSelected}
            className={`pricing-toggle-option ${isSelected ? 'selected' : ''} ${opt.highlight ? 'highlight' : ''}`}
            onClick={() => onSelectDuration(opt.id)}
          >
            {opt.badge && <span className="pricing-toggle-badge">{opt.badge}</span>}
            <span className="pricing-toggle-title">{opt.label}</span>
            {opt.saveText && <span className="pricing-toggle-save">{opt.saveText}</span>}
          </button>
        );
      })}
    </div>
  );
}
