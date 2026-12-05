import { useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { LuArrowRight, LuArrowUpRight } from 'react-icons/lu';
import { useLanguage } from '../../hooks/useLanguage';
import { getAuthToken } from '../../utils/authStorage';
import heroStudyDesk from '../../assets/hero-study-desk.webp';
import './HeroSection.css';

const EXAM_TRACKS = [
  { key: 'hsc', href: '#questionbank', isRoute: false },
  { key: 'engineering', href: '#questionbank', isRoute: false },
  { key: 'medical', href: '#questionbank', isRoute: false },
  { key: 'university', href: '#questionbank', isRoute: false },
  { key: 'ielts', href: '/ielts-prep', isRoute: true },
];

export default function HeroSection() {
  const { t } = useLanguage();
  const isLoggedIn = Boolean(getAuthToken());
  const reduce = useReducedMotion();
  const heroRef = useRef(null);

  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const sceneY = useTransform(scrollYProgress, [0, 1], [0, 56]);
  const sceneScale = useTransform(scrollYProgress, [0, 1], [1, 1.045]);

  return (
    <section
      className="lp-hero"
      id="hero"
      ref={heroRef}
      aria-label="Hero Introduction"
    >
      <div className="lp-hero__scene" aria-hidden="true">
        <motion.img
          src={heroStudyDesk}
          alt=""
          width={1376}
          height={768}
          fetchPriority="high"
          decoding="async"
          className="lp-hero__scene-img"
          style={reduce ? undefined : { y: sceneY, scale: sceneScale }}
        />
        <div className="lp-hero__veil" />
      </div>

      <div className="lp-container lp-hero__inner">
        <div className="lp-hero__copy">
          <h1 className="lp-hero__title">{t('hero.title')}</h1>
          <p className="lp-hero__subtitle">{t('hero.subtitle')}</p>

          <div className="lp-hero__actions">
            {isLoggedIn ? (
              <Link to="/dashboard" className="lp-btn lp-btn--primary lp-hero__cta">
                <span>{t('hero.cta_dashboard')}</span>
                <LuArrowRight aria-hidden="true" />
              </Link>
            ) : (
              <Link to="/signup" className="lp-btn lp-btn--primary lp-hero__cta">
                <span>{t('hero.cta_primary')}</span>
                <LuArrowRight aria-hidden="true" />
              </Link>
            )}
            <a href="#features" className="lp-btn lp-btn--secondary lp-hero__cta">
              {t('hero.cta_secondary')}
            </a>
          </div>
        </div>

        <div className="lp-hero__mobile-scene">
          <img
            src={heroStudyDesk}
            alt={t('hero.scene_alt')}
            width={1376}
            height={768}
            fetchPriority="high"
            decoding="async"
            className="lp-hero__mobile-img"
          />
        </div>

        <nav className="lp-hero__tracks" aria-label={t('hero.tracks_label')}>
          <span className="lp-hero__tracks-label">{t('hero.tracks_label')}</span>
          <ul className="lp-hero__track-list">
            {EXAM_TRACKS.map(({ key, href, isRoute }) => (
              <li key={key}>
                {isRoute ? (
                  <Link to={href} className="lp-hero__track-link">
                    <span>{t(`hero.track.${key}`)}</span>
                    <LuArrowUpRight aria-hidden="true" />
                  </Link>
                ) : (
                  <a href={href} className="lp-hero__track-link">
                    <span>{t(`hero.track.${key}`)}</span>
                    <LuArrowUpRight aria-hidden="true" />
                  </a>
                )}
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  );
}
