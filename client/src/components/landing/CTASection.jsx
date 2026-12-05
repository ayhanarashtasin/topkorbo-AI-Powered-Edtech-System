import { Link } from 'react-router-dom';
import { LuArrowRight } from 'react-icons/lu';
import { useLanguage } from '../../hooks/useLanguage';
import { getAuthToken } from '../../utils/authStorage';
import { Reveal } from './MotionPrimitives';
import './CTASection.css';

export default function CTASection() {
  const { t } = useLanguage();
  const isLoggedIn = Boolean(getAuthToken());

  return (
    <section
      className="lp-section lp-section--surface lp-cta"
      id="cta"
      aria-labelledby="cta-heading"
    >
      <div className="lp-container">
        <Reveal className="lp-cta__card">
          <div className="lp-cta__copy">
            <p className="lp-kicker">{t('cta.kicker')}</p>
            <h2 className="lp-heading" id="cta-heading">
              {t('cta.title')}
            </h2>
            <p className="lp-lead lp-cta__lead">{t('cta.subtitle')}</p>
          </div>

          <div className="lp-cta__actions">
            {isLoggedIn ? (
              <Link to="/dashboard" className="lp-btn lp-btn--primary">
                <span>{t('hero.cta_dashboard')}</span>
                <LuArrowRight aria-hidden="true" />
              </Link>
            ) : (
              <Link to="/signup" className="lp-btn lp-btn--primary">
                <span>{t('cta.primary')}</span>
                <LuArrowRight aria-hidden="true" />
              </Link>
            )}
            <Link to="/pricing" className="lp-btn lp-btn--secondary">
              {t('cta.secondary')}
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
