import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { LuArrowRight, LuShieldCheck, LuVideo } from 'react-icons/lu';
import { useLanguage } from '../../hooks/useLanguage';
import { Reveal } from './MotionPrimitives';
import { EXPO_OUT } from './motionTokens';
import './MentorSection.css';

const MENTOR_TRACK_KEYS = ['hsc', 'engineering', 'medical', 'university', 'ielts'];

const UNIVERSITY_TRACKS = ['BUET', 'DU', 'DMC', 'CUET', 'KUET', 'RUET', 'RU', 'SUST'];

const TRACK_TO_UNIS = {
  hsc: UNIVERSITY_TRACKS,
  engineering: ['BUET', 'CUET', 'KUET', 'RUET', 'SUST'],
  medical: ['DMC'],
  university: ['DU', 'RU', 'SUST'],
  ielts: UNIVERSITY_TRACKS,
};

export default function MentorSection() {
  const { t } = useLanguage();
  const reduce = useReducedMotion();
  const [selectedTrack, setSelectedTrack] = useState('engineering');

  const activeUnis = TRACK_TO_UNIS[selectedTrack] || UNIVERSITY_TRACKS;

  const steps = [
    { num: t('mentor.step_1_num'), title: t('mentor.step_1_title'), desc: t('mentor.step_1_desc') },
    { num: t('mentor.step_2_num'), title: t('mentor.step_2_title'), desc: t('mentor.step_2_desc') },
    { num: t('mentor.step_3_num'), title: t('mentor.step_3_title'), desc: t('mentor.step_3_desc') },
  ];

  return (
    <section
      className="lp-section lp-section--stone lp-mentors"
      id="mentors"
      aria-label="Expert University Mentors"
    >
      <div className="lp-container">
        <Reveal>
          <div className="lp-section-head">
            <div>
              <p className="lp-kicker">{t('mentor.kicker')}</p>
              <h2 className="lp-heading">{t('mentor.title')}</h2>
            </div>
            <p className="lp-lead">{t('mentor.subtitle')}</p>
          </div>
        </Reveal>

        <div className="lp-mentors__layout">
          <ol className="lp-mentors__steps">
            {steps.map((step, idx) => (
              <motion.li
                className="lp-mentors__step"
                key={step.num}
                initial={reduce ? false : { opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.45, delay: idx * 0.06, ease: EXPO_OUT }}
              >
                <span className="lp-icon-tile lp-mentors__step-num lp-mono">
                  {step.num}
                </span>
                <div className="lp-mentors__step-copy">
                  <h3 className="lp-mentors__step-title">{step.title}</h3>
                  <p className="lp-mentors__step-desc">{step.desc}</p>
                </div>
              </motion.li>
            ))}
          </ol>

          <Reveal className="lp-mentors__card">
            <div className="lp-mentors__card-head">
              <span className="lp-icon-tile lp-icon-tile--sage lp-mentors__verified-icon" aria-hidden="true">
                <LuShieldCheck />
              </span>
              <span>{t('mentor.verified')}</span>
            </div>

            <div className="lp-mentors__group">
              <h3 className="lp-mentors__group-title">{t('mentor.tracks_title')}</h3>
              <div className="lp-mentors__tags" role="group" aria-label={t('mentor.tracks_title')}>
                {MENTOR_TRACK_KEYS.map((key) => {
                  const isActive = selectedTrack === key;
                  return (
                    <button
                      type="button"
                      key={key}
                      aria-pressed={isActive}
                      className={
                        isActive
                          ? 'lp-mentors__tag lp-mentors__tag--btn is-active'
                          : 'lp-mentors__tag lp-mentors__tag--btn'
                      }
                      onClick={() => setSelectedTrack(key)}
                    >
                      {t(`mentor.track.${key}`)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lp-mentors__group">
              <h3 className="lp-mentors__group-title">{t('mentor.institutions_title')}</h3>
              <ul className="lp-mentors__tags">
                {UNIVERSITY_TRACKS.map((uni) => {
                  const highlighted = activeUnis.includes(uni);
                  return (
                    <li
                      className={
                        highlighted
                          ? 'lp-mentors__tag lp-mentors__uni lp-mono is-highlighted'
                          : 'lp-mentors__tag lp-mentors__uni lp-mono is-dimmed'
                      }
                      key={uni}
                    >
                      {uni}
                    </li>
                  );
                })}
              </ul>
            </div>

            <div className="lp-mentors__actions">
              <Link to="/student/find-mentor" className="lp-btn lp-btn--primary">
                <LuVideo aria-hidden="true" />
                <span>{t('mentor.cta_find')}</span>
              </Link>
              <Link to="/teacher" className="lp-btn lp-btn--secondary">
                <span>{t('mentor.cta_apply')}</span>
                <LuArrowRight aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
