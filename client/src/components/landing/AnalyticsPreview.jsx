import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import {
  LuArrowRight,
  LuChartColumn,
  LuClock,
  LuHistory,
  LuTrendingUp,
} from 'react-icons/lu';
import { useLanguage } from '../../hooks/useLanguage';
import { Reveal } from './MotionPrimitives';
import { EXPO_OUT, SPRING_PILL } from './motionTokens';
import './AnalyticsPreview.css';

const TRACKED_STREAMS = [
  { id: 'mock', route: '/mock-test' },
  { id: 'arena', route: '/contests' },
  { id: 'written', route: '/ielts-prep' },
  { id: 'routine', route: '/study-routine' },
];

export default function AnalyticsPreview() {
  const { t } = useLanguage();
  const reduce = useReducedMotion();
  const [activeStream, setActiveStream] = useState(TRACKED_STREAMS[0].id);

  const signals = [
    { Icon: LuChartColumn, tint: 'sage', title: t('analytics.signal_1_title'), desc: t('analytics.signal_1_desc') },
    { Icon: LuTrendingUp, tint: 'warm', title: t('analytics.signal_2_title'), desc: t('analytics.signal_2_desc') },
    { Icon: LuClock, tint: 'ochre', title: t('analytics.signal_3_title'), desc: t('analytics.signal_3_desc') },
    { Icon: LuHistory, tint: 'slate', title: t('analytics.signal_4_title'), desc: t('analytics.signal_4_desc') },
  ];

  return (
    <section
      className="lp-section lp-section--surface lp-analytics"
      id="analytics"
      aria-labelledby="analytics-heading"
    >
      <div className="lp-container">
        <Reveal>
          <div className="lp-section-head">
            <div>
              <p className="lp-kicker">{t('analytics.kicker')}</p>
              <h2 className="lp-heading" id="analytics-heading">
                {t('analytics.title')}
              </h2>
            </div>
            <p className="lp-lead">{t('analytics.subtitle')}</p>
          </div>
        </Reveal>

        <div className="lp-analytics__layout">
          <Reveal className="lp-analytics__panel">
            <div className="lp-analytics__panel-head">
              <h3 className="lp-analytics__panel-title">{t('analytics.schematic_title')}</h3>
              <span className="lp-analytics__panel-meta lp-mono">
                {t('analytics.schematic_meta')}
              </span>
            </div>

            <div className="lp-analytics__streams">
              {TRACKED_STREAMS.map(({ id, route }) => {
                const isSelected = activeStream === id;
                return (
                  <button
                    type="button"
                    key={id}
                    aria-pressed={isSelected}
                    className={
                      isSelected
                        ? 'lp-analytics__stream is-active'
                        : 'lp-analytics__stream'
                    }
                    onClick={() => setActiveStream(id)}
                  >
                    {isSelected && (
                      <motion.span
                        layoutId={reduce ? undefined : 'analytics-stream-rail'}
                        className="lp-analytics__stream-rail"
                        transition={SPRING_PILL}
                        aria-hidden="true"
                      />
                    )}
                    <div className="lp-analytics__stream-head">
                      <span className="lp-analytics__stream-name">
                        {t(`analytics.stream.${id}.source`)}
                      </span>
                      <span className="lp-analytics__stream-route lp-mono">{route}</span>
                    </div>
                    <ul className="lp-analytics__outputs">
                      {[1, 2, 3].map((n) => (
                        <li className="lp-analytics__output" key={n}>
                          {t(`analytics.stream.${id}.out_${n}`)}
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          </Reveal>

          <div className="lp-analytics__aside">
            <ul className="lp-analytics__signals">
              {signals.map(({ Icon, tint, title, desc }, idx) => (
                <motion.li
                  className="lp-analytics__signal"
                  key={title}
                  initial={reduce ? false : { opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.16 }}
                  transition={{ duration: 0.45, delay: idx * 0.055, ease: EXPO_OUT }}
                >
                  <span
                    className={`lp-icon-tile lp-icon-tile--${tint} lp-analytics__signal-icon`}
                    aria-hidden="true"
                  >
                    <Icon />
                  </span>
                  <div className="lp-analytics__signal-copy">
                    <h3 className="lp-analytics__signal-title">{title}</h3>
                    <p className="lp-analytics__signal-desc">{desc}</p>
                  </div>
                </motion.li>
              ))}
            </ul>

            <Link to="/practice-history" className="lp-link lp-analytics__cta">
              <span>{t('analytics.cta')}</span>
              <LuArrowRight aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
