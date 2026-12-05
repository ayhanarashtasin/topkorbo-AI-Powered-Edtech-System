import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  LuArrowRight,
  LuBookOpen,
  LuCalendar,
  LuClipboardCheck,
  LuGlobe,
  LuLibrary,
  LuMessageCircleQuestion,
  LuMessageSquare,
  LuSwords,
  LuTrophy,
  LuUsers,
} from 'react-icons/lu';
import { useLanguage } from '../../hooks/useLanguage';
import { Reveal } from './MotionPrimitives';
import { EXPO_OUT, SPRING_PILL } from './motionTokens';
import './FeaturesGrid.css';

const FILTER_GROUPS = [
  { id: 'all', count: 10 },
  { id: 'practice', count: 4 },
  { id: 'compete', count: 2 },
  { id: 'ai', count: 2 },
  { id: 'community', count: 2 },
];

const MODULES = [
  { key: 'arena', Icon: LuTrophy, href: '#arena', group: 'compete', tint: 'warm', lead: true },
  { key: 'ai', Icon: LuMessageCircleQuestion, href: '#ai', group: 'ai', tint: 'ochre', lead: true },
  { key: 'questionbank', Icon: LuLibrary, href: '#questionbank', group: 'practice', tint: 'sage' },
  { key: 'battle', Icon: LuSwords, href: '#battle', group: 'compete', tint: 'warm' },
  { key: 'reading_library', Icon: LuBookOpen, href: '#ai', group: 'practice', tint: 'ochre' },
  { key: 'mock_test', Icon: LuClipboardCheck, href: '#analytics', group: 'practice', tint: 'sage' },
  { key: 'ielts', Icon: LuGlobe, href: '/ielts-prep', group: 'practice', tint: 'sage' },
  { key: 'mentor', Icon: LuUsers, href: '#mentors', group: 'community', tint: 'slate' },
  { key: 'forum', Icon: LuMessageSquare, href: '/forum', group: 'community', tint: 'slate' },
  { key: 'study_routine', Icon: LuCalendar, href: '#ai', group: 'ai', tint: 'ochre' },
];

const ARENA_SPARK_HEIGHTS = [26, 38, 48, 58, 70, 80, 90, 100];

export default function FeaturesGrid() {
  const { t } = useLanguage();
  const reduce = useReducedMotion();
  const [activeGroup, setActiveGroup] = useState('all');

  const visible =
    activeGroup === 'all'
      ? MODULES
      : MODULES.filter((mod) => mod.group === activeGroup);

  const featured = activeGroup === 'all' ? visible.filter((m) => m.lead) : [];
  const gridItems = activeGroup === 'all' ? visible.filter((m) => !m.lead) : visible;

  const renderCardLink = (href, className, children) =>
    href.startsWith('/') ? (
      <Link to={href} className={className}>
        {children}
      </Link>
    ) : (
      <a href={href} className={className}>
        {children}
      </a>
    );

  return (
    <section
      className="lp-section lp-section--stone lp-features"
      id="features"
      aria-labelledby="features-heading"
    >
      <div className="lp-container">
        <Reveal>
          <div className="lp-section-head">
            <div>
              <p className="lp-kicker">{t('features.kicker')}</p>
              <h2 className="lp-heading" id="features-heading">
                {t('features.title')}
              </h2>
            </div>
            <p className="lp-lead">{t('features.subtitle')}</p>
          </div>
        </Reveal>

        <div
          className="lp-features__dock"
          role="tablist"
          aria-label={t('features.filter_label')}
        >
          {FILTER_GROUPS.map(({ id, count }) => {
            const selected = activeGroup === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={
                  selected
                    ? 'lp-features__filter is-active'
                    : 'lp-features__filter'
                }
                onClick={() => setActiveGroup(id)}
              >
                {selected && (
                  <motion.span
                    layoutId={reduce ? undefined : 'features-filter-pill'}
                    className="lp-features__filter-bg"
                    transition={SPRING_PILL}
                    aria-hidden="true"
                  />
                )}
                <span className="lp-features__filter-text">
                  {t(`features.filter.${id}`)}
                </span>
                <span className="lp-features__filter-count lp-mono">{count}</span>
              </button>
            );
          })}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={activeGroup}
            initial={reduce ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? undefined : { opacity: 0, y: -8 }}
            transition={{ duration: 0.28, ease: EXPO_OUT }}
          >
            {featured.length > 0 && (
              <div className="lp-features__featured">
                {featured.map(({ key, Icon, href, tint }, idx) => (
                  <motion.div
                    key={key}
                    initial={reduce ? false : { opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.16 }}
                    transition={{ duration: 0.48, delay: idx * 0.06, ease: EXPO_OUT }}
                  >
                    {renderCardLink(
                      href,
                      'lp-features__card lp-features__card--lead',
                      <>
                        <div className="lp-features__lead-top">
                          <span
                            className={`lp-icon-tile lp-icon-tile--${tint} lp-features__icon-box`}
                            aria-hidden="true"
                          >
                            <Icon />
                          </span>
                          <div className="lp-features__body">
                            <div className="lp-features__row">
                              <h3 className="lp-features__title">
                                {t(`features.${key}.title`)}
                              </h3>
                              <LuArrowRight
                                className="lp-features__arrow"
                                aria-hidden="true"
                              />
                            </div>
                            <p className="lp-features__desc">
                              {t(`features.${key}.desc`)}
                            </p>
                          </div>
                        </div>

                        {key === 'arena' ? (
                          <div className="lp-features__mini-viz" aria-hidden="true">
                            <span className="lp-features__mini-label lp-mono">
                              {t('arena.ladder_meta')}
                            </span>
                            <span className="lp-features__spark">
                              {ARENA_SPARK_HEIGHTS.map((h, i) => (
                                <span
                                  key={h}
                                  className={
                                    i === ARENA_SPARK_HEIGHTS.length - 1
                                      ? 'lp-features__spark-bar is-top'
                                      : 'lp-features__spark-bar'
                                  }
                                  style={{ height: `${h}%` }}
                                />
                              ))}
                            </span>
                          </div>
                        ) : (
                          <div className="lp-features__mini-viz" aria-hidden="true">
                            <span className="lp-features__mini-label lp-mono">
                              {t('features.ai_scopes')}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </motion.div>
                ))}
              </div>
            )}

            <div className="lp-features__grid">
              {gridItems.map(({ key, Icon, href, tint }, idx) => (
                <motion.div
                  key={key}
                  initial={reduce ? false : { opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.14 }}
                  transition={{
                    duration: 0.44,
                    delay: Math.min(idx * 0.04, 0.24),
                    ease: EXPO_OUT,
                  }}
                >
                  {renderCardLink(
                    href,
                    'lp-features__card',
                    <>
                      <div className="lp-features__card-head">
                        <span
                          className={`lp-icon-tile lp-icon-tile--${tint} lp-features__icon-box`}
                          aria-hidden="true"
                        >
                          <Icon />
                        </span>
                        <LuArrowRight
                          className="lp-features__arrow"
                          aria-hidden="true"
                        />
                      </div>
                      <h3 className="lp-features__title">
                        {t(`features.${key}.title`)}
                      </h3>
                      <p className="lp-features__desc">
                        {t(`features.${key}.desc`)}
                      </p>
                    </>
                  )}
                </motion.div>
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </section>
  );
}
