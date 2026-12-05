import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  LuArrowRight,
  LuFlame,
  LuShield,
  LuSwords,
  LuUsers,
} from 'react-icons/lu';
import { useLanguage } from '../../hooks/useLanguage';
import { Reveal } from './MotionPrimitives';
import { EXPO_OUT, SPRING_PILL } from './motionTokens';
import './BattleArena.css';

const MODES = [
  { id: 'duel', labelKey: 'battle.1v1', Icon: LuSwords, teamSize: 1, openCount: 0 },
  { id: 'squad', labelKey: 'battle.5v5', Icon: LuUsers, teamSize: 5, openCount: 0 },
  { id: 'platoon', labelKey: 'battle.10v10', Icon: LuShield, teamSize: 10, openCount: 0 },
  { id: 'raid', labelKey: 'battle.20', Icon: LuFlame, teamSize: 0, openCount: 20 },
];

// Matches SUBJECTS in client/src/pages/Battle.jsx
const BATTLE_SUBJECT_KEYS = [
  'physics',
  'chemistry',
  'higher_math',
  'biology',
  'english',
  'bangla',
  'ict',
  'gk',
  'iba',
];

function FormationVisualizer({ mode, subjectLabel, ratioLabel, reduce }) {
  if (mode.openCount > 0) {
    const seats = Array.from({ length: mode.openCount }, (_, i) => i + 1);
    return (
      <div className="lp-battle__viz" aria-hidden="true">
        <div className="lp-battle__viz-head">
          <span className="lp-battle__viz-pool">{subjectLabel}</span>
          <span className="lp-battle__viz-ratio lp-mono">{ratioLabel}</span>
        </div>
        <div className="lp-battle__raid-grid">
          {seats.map((num, idx) => (
            <motion.span
              key={num}
              className={
                num <= 3
                  ? 'lp-battle__seat lp-battle__seat--podium lp-mono'
                  : 'lp-battle__seat lp-mono'
              }
              initial={reduce ? false : { opacity: 0, scale: 0.72 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.28, delay: idx * 0.015, ease: EXPO_OUT }}
            >
              {num}
            </motion.span>
          ))}
        </div>
      </div>
    );
  }

  const sideSlots = Array.from({ length: mode.teamSize }, (_, i) => i + 1);
  const gridClass =
    mode.teamSize === 1
      ? 'lp-battle__side-grid lp-battle__side-grid--single'
      : mode.teamSize === 5
        ? 'lp-battle__side-grid lp-battle__side-grid--five'
        : 'lp-battle__side-grid lp-battle__side-grid--ten';

  return (
    <div className="lp-battle__viz" aria-hidden="true">
      <div className="lp-battle__viz-head">
        <span className="lp-battle__viz-pool">{subjectLabel}</span>
        <span className="lp-battle__viz-ratio lp-mono">{ratioLabel}</span>
      </div>
      <div className="lp-battle__sides">
        <div className={gridClass}>
          {sideSlots.map((n, idx) => (
            <motion.span
              key={`a-${n}`}
              className="lp-battle__seat lp-battle__seat--side-a lp-mono"
              initial={reduce ? false : { opacity: 0, x: -8, scale: 0.8 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ duration: 0.3, delay: idx * 0.025, ease: EXPO_OUT }}
            >
              A{mode.teamSize > 1 ? n : ''}
            </motion.span>
          ))}
        </div>

        <span className="lp-battle__vs lp-mono">VS</span>

        <div className={gridClass}>
          {sideSlots.map((n, idx) => (
            <motion.span
              key={`b-${n}`}
              className="lp-battle__seat lp-battle__seat--side-b lp-mono"
              initial={reduce ? false : { opacity: 0, x: 8, scale: 0.8 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{ duration: 0.3, delay: idx * 0.025, ease: EXPO_OUT }}
            >
              B{mode.teamSize > 1 ? n : ''}
            </motion.span>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function BattleArena() {
  const { t } = useLanguage();
  const reduce = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedSubject, setSelectedSubject] = useState(BATTLE_SUBJECT_KEYS[0]);
  const tabRefs = useRef([]);
  const mode = MODES[activeIndex];

  const handleKeyDown = (event, index) => {
    let next = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      next = (index + 1) % MODES.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      next = (index - 1 + MODES.length) % MODES.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = MODES.length - 1;
    }
    if (next === null) return;
    event.preventDefault();
    setActiveIndex(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <section
      className="lp-section lp-section--surface lp-battle"
      id="battle"
      aria-labelledby="battle-heading"
    >
      <div className="lp-container">
        <Reveal>
          <div className="lp-section-head">
            <div>
              <p className="lp-kicker">{t('battle.kicker')}</p>
              <h2 className="lp-heading" id="battle-heading">
                {t('battle.title')}
              </h2>
            </div>
            <p className="lp-lead">{t('battle.subtitle')}</p>
          </div>
        </Reveal>

        <Reveal className="lp-battle__shell">
          <div
            className="lp-battle__tabs"
            role="tablist"
            aria-label={t('battle.modes')}
          >
            {MODES.map(({ id, labelKey, Icon }, index) => {
              const selected = index === activeIndex;
              return (
                <button
                  key={id}
                  id={`battle-tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="battle-panel"
                  tabIndex={selected ? 0 : -1}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  className={selected ? 'lp-battle__tab is-active' : 'lp-battle__tab'}
                  onClick={() => setActiveIndex(index)}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                >
                  {selected && (
                    <motion.span
                      layoutId={reduce ? undefined : 'battle-tab-rail'}
                      className="lp-battle__tab-rail"
                      transition={SPRING_PILL}
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`lp-icon-tile ${selected ? 'lp-icon-tile--warm' : ''} lp-battle__tab-icon`}
                    aria-hidden="true"
                  >
                    <Icon />
                  </span>
                  <span className="lp-battle__tab-label">{t(labelKey)}</span>
                  <span className="lp-battle__tab-ratio lp-mono">
                    {t(`battle.mode.${id}.ratio`)}
                  </span>
                </button>
              );
            })}
          </div>

          <div
            className="lp-battle__panel"
            id="battle-panel"
            role="tabpanel"
            aria-labelledby={`battle-tab-${mode.id}`}
          >
            <AnimatePresence mode="wait">
              <motion.div
                key={mode.id}
                initial={reduce ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: EXPO_OUT }}
              >
                <div className="lp-battle__overview">
                  <div className="lp-battle__overview-copy">
                    <h3 className="lp-battle__mode-title">{t(mode.labelKey)}</h3>
                    <p className="lp-battle__mode-desc">
                      {t(`battle.mode.${mode.id}.desc`)}
                    </p>
                    <Link to="/battle" className="lp-btn lp-btn--primary lp-battle__cta">
                      <span>{t('battle.cta')}</span>
                      <LuArrowRight aria-hidden="true" />
                    </Link>
                  </div>

                  <FormationVisualizer
                    mode={mode}
                    subjectLabel={t(`battle.subject.${selectedSubject}`)}
                    ratioLabel={t(`battle.mode.${mode.id}.ratio`)}
                    reduce={reduce}
                  />
                </div>

                <dl className="lp-battle__specs">
                  <div className="lp-battle__spec">
                    <dt>{t('battle.spec_players')}</dt>
                    <dd className="lp-mono">{t(`battle.mode.${mode.id}.players`)}</dd>
                  </div>
                  <div className="lp-battle__spec">
                    <dt>{t('battle.spec_format')}</dt>
                    <dd>{t(`battle.mode.${mode.id}.format`)}</dd>
                  </div>
                  <div className="lp-battle__spec">
                    <dt>{t('battle.spec_scoring')}</dt>
                    <dd>{t(`battle.mode.${mode.id}.scoring`)}</dd>
                  </div>
                </dl>
              </motion.div>
            </AnimatePresence>

            <div className="lp-battle__subjects">
              <span className="lp-battle__subjects-label">
                {t('battle.subjects_label')}
              </span>
              <div className="lp-battle__subject-list" role="group" aria-label={t('battle.subjects_label')}>
                {BATTLE_SUBJECT_KEYS.map((key) => {
                  const isActive = selectedSubject === key;
                  return (
                    <button
                      type="button"
                      key={key}
                      aria-pressed={isActive}
                      className={
                        isActive
                          ? 'lp-battle__subject is-active'
                          : 'lp-battle__subject'
                      }
                      onClick={() => setSelectedSubject(key)}
                    >
                      {isActive && (
                        <motion.span
                          layoutId={reduce ? undefined : 'battle-subject-pill'}
                          className="lp-battle__subject-bg"
                          transition={SPRING_PILL}
                          aria-hidden="true"
                        />
                      )}
                      <span className="lp-battle__subject-text">
                        {t(`battle.subject.${key}`)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
