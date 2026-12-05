import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import {
  LuArrowRight,
  LuBookOpen,
  LuCalendar,
  LuFileText,
  LuMessageCircleQuestion,
  LuRotateCcw,
} from 'react-icons/lu';
import { useLanguage } from '../../hooks/useLanguage';
import { Reveal } from './MotionPrimitives';
import { EXPO_OUT, SPRING_PILL } from './motionTokens';
import './AISection.css';

const CAPABILITIES = [
  { id: 'question', Icon: LuMessageCircleQuestion, href: '/qbank', tint: 'warm' },
  { id: 'evaluation', Icon: LuFileText, href: '/mock-test', tint: 'sage' },
  { id: 'reading', Icon: LuBookOpen, href: '/reading-books', tint: 'ochre' },
  { id: 'routine', Icon: LuCalendar, href: '/study-routine', tint: 'slate' },
];

export default function AISection() {
  const { t } = useLanguage();
  const reduce = useReducedMotion();
  const tabRefs = useRef([]);
  const [activeId, setActiveId] = useState(CAPABILITIES[0].id);
  const [replayTick, setReplayTick] = useState(0);

  const items = CAPABILITIES.map((cap) => ({
    ...cap,
    title: t(`ai.capability.${cap.id}.title`),
    description: t(`ai.capability.${cap.id}.description`),
    context: t(`ai.capability.${cap.id}.context`),
    prompt: t(`ai.capability.${cap.id}.prompt`),
    reply: t(`ai.capability.${cap.id}.reply`),
    tags: [1, 2, 3].map((n) => t(`ai.capability.${cap.id}.tag_${n}`)),
    action: t(`ai.capability.${cap.id}.action`),
  }));

  const active = items.find((item) => item.id === activeId) || items[0];
  const ActiveIcon = active.Icon;

  const handleKeyDown = (event, index) => {
    let next = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      next = (index + 1) % items.length;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      next = (index - 1 + items.length) % items.length;
    } else if (event.key === 'Home') {
      next = 0;
    } else if (event.key === 'End') {
      next = items.length - 1;
    }
    if (next === null) return;
    event.preventDefault();
    setActiveId(items[next].id);
    tabRefs.current[next]?.focus();
  };

  return (
    <section
      className="lp-section lp-section--stone lp-ai"
      id="ai"
      aria-labelledby="ai-section-title"
    >
      <div className="lp-container">
        <Reveal>
          <div className="lp-section-head">
            <div>
              <p className="lp-kicker">{t('ai.eyebrow')}</p>
              <h2 className="lp-heading" id="ai-section-title">
                {t('ai.title')}
              </h2>
            </div>
            <p className="lp-lead">{t('ai.subtitle')}</p>
          </div>
        </Reveal>

        <div className="lp-ai__layout">
          <div
            className="lp-ai__tabs"
            role="tablist"
            aria-label={t('ai.capabilities_label')}
            aria-orientation="vertical"
          >
            {items.map(({ id, Icon, tint, title, description }, index) => {
              const selected = id === active.id;
              return (
                <button
                  key={id}
                  id={`ai-capability-tab-${id}`}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls="ai-capability-panel"
                  tabIndex={selected ? 0 : -1}
                  ref={(node) => {
                    tabRefs.current[index] = node;
                  }}
                  className={selected ? 'lp-ai__tab is-active' : 'lp-ai__tab'}
                  onClick={() => setActiveId(id)}
                  onKeyDown={(event) => handleKeyDown(event, index)}
                >
                  {selected && (
                    <motion.span
                      layoutId={reduce ? undefined : 'ai-active-rail'}
                      className="lp-ai__tab-rail"
                      transition={SPRING_PILL}
                      aria-hidden="true"
                    />
                  )}
                  <span
                    className={`lp-icon-tile ${selected ? `lp-icon-tile--${tint}` : ''} lp-ai__tab-icon`}
                    aria-hidden="true"
                  >
                    <Icon />
                  </span>
                  <span className="lp-ai__tab-copy">
                    <span className="lp-ai__tab-title">{title}</span>
                    <span className="lp-ai__tab-desc">{description}</span>
                  </span>
                </button>
              );
            })}
          </div>

          <Reveal className="lp-ai__panel-wrap">
            <div
              className="lp-ai__panel"
              id="ai-capability-panel"
              role="tabpanel"
              aria-labelledby={`ai-capability-tab-${active.id}`}
            >
              <div className="lp-ai__panel-head">
                <div className="lp-ai__panel-head-left">
                  <span
                    className={`lp-icon-tile lp-icon-tile--${active.tint} lp-ai__panel-icon`}
                    aria-hidden="true"
                  >
                    <ActiveIcon />
                  </span>
                  <div>
                    <h3 className="lp-ai__panel-title">{t('ai.preview_title')}</h3>
                    <p className="lp-ai__panel-sub">{t('ai.preview_subtitle')}</p>
                  </div>
                </div>
                <div className="lp-ai__panel-head-right">
                  <span className="lp-ai__panel-meta lp-mono">{active.title}</span>
                  <button
                    type="button"
                    className="lp-ai__replay-btn"
                    onClick={() => setReplayTick((n) => n + 1)}
                    aria-label={t('ai.replay')}
                    title={t('ai.replay')}
                  >
                    <LuRotateCcw aria-hidden="true" />
                  </button>
                </div>
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={`${active.id}-${replayTick}`}
                  className="lp-ai__panel-body"
                  initial={reduce ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduce ? undefined : { opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: EXPO_OUT }}
                >
                  <div className="lp-ai__context">
                    <span className="lp-ai__context-label">{t('ai.context_label')}</span>
                    <span className="lp-ai__context-value">{active.context}</span>
                  </div>

                  <div className="lp-ai__thread" aria-label={t('ai.example_label')}>
                    <motion.div
                      className="lp-ai__msg lp-ai__msg--user"
                      initial={reduce ? false : { opacity: 0, x: 14, y: 4 }}
                      animate={{ opacity: 1, x: 0, y: 0 }}
                      transition={{ duration: 0.34, delay: 0.04, ease: EXPO_OUT }}
                    >
                      <span className="lp-ai__msg-role">{t('ai.student_label')}</span>
                      <p className="lp-ai__msg-text">{active.prompt}</p>
                    </motion.div>

                    <motion.div
                      className="lp-ai__msg lp-ai__msg--tutor"
                      initial={reduce ? false : { opacity: 0, x: -14, y: 6 }}
                      animate={{ opacity: 1, x: 0, y: 0 }}
                      transition={{ duration: 0.38, delay: 0.16, ease: EXPO_OUT }}
                    >
                      <span className="lp-ai__msg-role">{t('ai.tutor_label')}</span>
                      <p className="lp-ai__msg-text">{active.reply}</p>
                    </motion.div>
                  </div>

                  <div className="lp-ai__footer">
                    <div>
                      <span className="lp-ai__uses-label">{t('ai.uses_label')}</span>
                      <ul className="lp-ai__tags">
                        {active.tags.map((tag, idx) => (
                          <motion.li
                            className="lp-ai__tag"
                            key={tag}
                            initial={reduce ? false : { opacity: 0, y: 6 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{
                              duration: 0.28,
                              delay: 0.22 + idx * 0.045,
                              ease: EXPO_OUT,
                            }}
                          >
                            {tag}
                          </motion.li>
                        ))}
                      </ul>
                    </div>

                    <Link to={active.href} className="lp-btn lp-btn--primary lp-ai__cta">
                      <span>{active.action}</span>
                      <LuArrowRight aria-hidden="true" />
                    </Link>
                  </div>
                </motion.div>
              </AnimatePresence>
            </div>
          </Reveal>
        </div>

        <p className="lp-ai__note">{t('ai.access_note')}</p>
      </div>
    </section>
  );
}
