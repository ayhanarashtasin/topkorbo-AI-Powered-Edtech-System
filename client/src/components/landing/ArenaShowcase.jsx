import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useInView, useReducedMotion } from 'framer-motion';
import {
  LuArrowRight,
  LuFlame,
  LuLayers,
  LuRadio,
  LuTrendingUp,
} from 'react-icons/lu';
import { useLanguage } from '../../hooks/useLanguage';
import { Reveal } from './MotionPrimitives';
import { EXPO_OUT, SPRING_PILL } from './motionTokens';
import './ArenaShowcase.css';

// Matches RATING_RANKS and settlement scoring in server/services/contestSettlementService.js
const RATING_TIERS = [
  { key: 'newbie', min: '0+', rating: 0, divKey: 'div_3', fill: 14 },
  { key: 'pupil', min: '1200+', rating: 1200, divKey: 'div_3', fill: 34 },
  { key: 'specialist', min: '1400+', rating: 1400, divKey: 'div_2', fill: 46 },
  { key: 'expert', min: '1600+', rating: 1600, divKey: 'div_2', fill: 58 },
  { key: 'candidate_master', min: '1900+', rating: 1900, divKey: 'div_1', fill: 72 },
  { key: 'master', min: '2100+', rating: 2100, divKey: 'div_1', fill: 84 },
  { key: 'international_master', min: '2300+', rating: 2300, divKey: 'div_1', fill: 92 },
  { key: 'grandmaster', min: '2400+', rating: 2400, divKey: 'div_1', fill: 100, top: true },
];

const DIVISION_FILTERS = ['all', 'div_3', 'div_2', 'div_1'];

// Coordinates for the real 8-tier Elo progression SVG curve (viewBox 0 0 560 92)
const CURVE_POINTS = RATING_TIERS.map((tier, idx) => {
  const x = 24 + (idx / (RATING_TIERS.length - 1)) * 512;
  const y = 78 - (tier.fill / 100) * 62;
  return { ...tier, x, y };
});

const CURVE_PATH = CURVE_POINTS.map((p, i) =>
  `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
).join(' ');

const CURVE_AREA = `${CURVE_PATH} L ${CURVE_POINTS[CURVE_POINTS.length - 1].x.toFixed(1)} 84 L ${CURVE_POINTS[0].x.toFixed(1)} 84 Z`;

export default function ArenaShowcase() {
  const { t } = useLanguage();
  const reduce = useReducedMotion();
  const [division, setDivision] = useState('all');
  const [selectedKey, setSelectedKey] = useState('grandmaster');
  const tableRef = useRef(null);
  const tableInView = useInView(tableRef, { once: true, amount: 0.1 });

  const visibleTiers =
    division === 'all'
      ? RATING_TIERS
      : RATING_TIERS.filter((tier) => tier.divKey === division);

  const activeTier =
    RATING_TIERS.find((tier) => tier.key === selectedKey) ||
    RATING_TIERS[RATING_TIERS.length - 1];

  const handleDivisionChange = (nextDiv) => {
    setDivision(nextDiv);
    if (nextDiv !== 'all') {
      const matching = RATING_TIERS.filter((tier) => tier.divKey === nextDiv);
      if (!matching.some((tier) => tier.key === selectedKey)) {
        setSelectedKey(matching[matching.length - 1].key);
      }
    }
  };

  const featureItems = [
    { Icon: LuTrendingUp, tint: 'warm', title: t('arena.rating_system'), desc: t('arena.rating_desc') },
    { Icon: LuLayers, tint: 'slate', title: t('arena.divisions'), desc: t('arena.divisions_desc') },
    { Icon: LuFlame, tint: 'ochre', title: t('arena.streaks'), desc: t('arena.streaks_desc') },
    { Icon: LuRadio, tint: 'sage', title: t('arena.live'), desc: t('arena.live_desc') },
  ];

  return (
    <section
      className="lp-section lp-section--surface lp-arena"
      id="arena"
      aria-labelledby="arena-heading"
    >
      <div className="lp-container">
        <Reveal>
          <div className="lp-section-head">
            <div>
              <p className="lp-kicker">{t('arena.kicker')}</p>
              <h2 className="lp-heading" id="arena-heading">
                {t('arena.title')}
              </h2>
            </div>
            <p className="lp-lead">{t('arena.subtitle')}</p>
          </div>
        </Reveal>

        <div className="lp-arena__layout">
          <Reveal className="lp-arena__panel">
            <div className="lp-arena__panel-head">
              <div>
                <h3 className="lp-arena__panel-title">{t('arena.ladder_title')}</h3>
                <span className="lp-arena__panel-meta lp-mono">{t('arena.ladder_meta')}</span>
              </div>

              <div
                className="lp-arena__div-tabs"
                role="tablist"
                aria-label={t('arena.col_division')}
              >
                {DIVISION_FILTERS.map((divId) => {
                  const isSelected = division === divId;
                  return (
                    <button
                      key={divId}
                      type="button"
                      role="tab"
                      aria-selected={isSelected}
                      className={
                        isSelected
                          ? 'lp-arena__div-tab is-active'
                          : 'lp-arena__div-tab'
                      }
                      onClick={() => handleDivisionChange(divId)}
                    >
                      {isSelected && (
                        <motion.span
                          layoutId={reduce ? undefined : 'arena-div-pill'}
                          className="lp-arena__div-tab-bg"
                          transition={SPRING_PILL}
                          aria-hidden="true"
                        />
                      )}
                      <span className="lp-arena__div-tab-text">
                        {divId === 'all' ? t('arena.div_all') : t(`arena.${divId}`)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Interactive 8-tier Elo progression curve */}
            <div className="lp-arena__curve-box">
              <div className="lp-arena__curve-readout">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeTier.key}
                    className="lp-arena__curve-badge"
                    initial={reduce ? false : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduce ? undefined : { opacity: 0, y: -4 }}
                    transition={{ duration: 0.2, ease: EXPO_OUT }}
                  >
                    <span className="lp-arena__curve-name">
                      {t(`arena.tier.${activeTier.key}`)}
                    </span>
                    <span className="lp-arena__curve-meta lp-mono">
                      {activeTier.min} · {t(`arena.${activeTier.divKey}`)}
                    </span>
                  </motion.div>
                </AnimatePresence>
                <span className="lp-arena__curve-hint">
                  {t('arena.curve_hint')}
                </span>
              </div>

              <svg
                className="lp-arena__curve-svg"
                viewBox="0 0 560 92"
                role="img"
                aria-label={t('arena.ladder_title')}
              >
                <defs>
                  <linearGradient id="lp-elo-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--lp-accent)" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="var(--lp-accent)" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d={CURVE_AREA} fill="url(#lp-elo-fill)" />
                <motion.path
                  d={CURVE_PATH}
                  fill="none"
                  stroke="var(--lp-accent)"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={reduce ? false : { pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ duration: 0.9, ease: EXPO_OUT }}
                />
                {CURVE_POINTS.map((pt) => {
                  const isActive = pt.key === activeTier.key;
                  const inFilter = division === 'all' || pt.divKey === division;
                  return (
                    <g
                      key={pt.key}
                      className="lp-arena__curve-node"
                      style={{ opacity: inFilter ? 1 : 0.3 }}
                      onClick={() => setSelectedKey(pt.key)}
                    >
                      <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                      {isActive && (
                        <motion.circle
                          cx={pt.x}
                          cy={pt.y}
                          r="9"
                          fill="var(--lp-accent)"
                          fillOpacity="0.2"
                          initial={reduce ? false : { scale: 0.6 }}
                          animate={{ scale: 1 }}
                          transition={SPRING_PILL}
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5 : 3.5}
                        fill={isActive ? 'var(--lp-accent)' : 'var(--lp-surface)'}
                        stroke="var(--lp-accent)"
                        strokeWidth="2"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>

            <div className="lp-arena__table-wrap" ref={tableRef}>
              <table className="lp-arena__table">
                <thead>
                  <tr>
                    <th scope="col">{t('arena.col_rank')}</th>
                    <th scope="col" className="lp-arena__col-bar" aria-label={t('arena.col_scale')} />
                    <th scope="col" className="lp-arena__col-num">{t('arena.col_threshold')}</th>
                    <th scope="col" className="lp-arena__col-num">{t('arena.col_division')}</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTiers.map((tier, idx) => {
                    const isSelected = tier.key === activeTier.key;
                    const rowClass = [
                      'lp-arena__row',
                      tier.top ? 'lp-arena__row--top' : '',
                      isSelected ? 'is-selected' : '',
                    ]
                      .filter(Boolean)
                      .join(' ');
                    return (
                      <tr
                        key={tier.key}
                        className={rowClass}
                        onClick={() => setSelectedKey(tier.key)}
                      >
                        <th scope="row" className="lp-arena__rank-cell">
                          <button
                            type="button"
                            className="lp-arena__rank-btn"
                            aria-pressed={isSelected}
                            onClick={() => setSelectedKey(tier.key)}
                          >
                            {t(`arena.tier.${tier.key}`)}
                          </button>
                        </th>
                        <td className="lp-arena__col-bar" aria-hidden="true">
                          <span className="lp-arena__bar-track">
                            <motion.span
                              className="lp-arena__bar-fill"
                              style={{ width: `${tier.fill}%` }}
                              initial={reduce ? false : { scaleX: 0 }}
                              animate={reduce || tableInView ? { scaleX: 1 } : { scaleX: 0 }}
                              transition={{
                                duration: 0.55,
                                delay: idx * 0.035,
                                ease: EXPO_OUT,
                              }}
                            />
                          </span>
                        </td>
                        <td className="lp-arena__col-num lp-mono">{tier.min}</td>
                        <td className="lp-arena__col-num lp-mono lp-arena__div-cell">
                          {t(`arena.${tier.divKey}`)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <dl className="lp-arena__rules">
              <div className="lp-arena__rule">
                <dt>{t('arena.rule_solve')}</dt>
                <dd className="lp-mono lp-arena__rule--pos">{t('arena.rule_solve_val')}</dd>
              </div>
              <div className="lp-arena__rule">
                <dt>{t('arena.rule_wrong')}</dt>
                <dd className="lp-mono lp-arena__rule--neg">{t('arena.rule_wrong_val')}</dd>
              </div>
              <div className="lp-arena__rule">
                <dt>{t('arena.rule_bonus')}</dt>
                <dd className="lp-mono">{t('arena.rule_bonus_val')}</dd>
              </div>
            </dl>
          </Reveal>

          <div className="lp-arena__aside">
            <ul className="lp-arena__features">
              {featureItems.map(({ Icon, tint, title, desc }, idx) => (
                <motion.li
                  className="lp-arena__feature"
                  key={title}
                  initial={reduce ? false : { opacity: 0, y: 14 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.16 }}
                  transition={{ duration: 0.45, delay: idx * 0.055, ease: EXPO_OUT }}
                >
                  <span
                    className={`lp-icon-tile lp-icon-tile--${tint} lp-arena__feature-icon`}
                    aria-hidden="true"
                  >
                    <Icon />
                  </span>
                  <div className="lp-arena__feature-copy">
                    <h3 className="lp-arena__feature-title">{title}</h3>
                    <p className="lp-arena__feature-desc">{desc}</p>
                  </div>
                </motion.li>
              ))}
            </ul>

            <Link to="/contests" className="lp-link lp-arena__cta">
              <span>{t('arena.cta')}</span>
              <LuArrowRight aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
