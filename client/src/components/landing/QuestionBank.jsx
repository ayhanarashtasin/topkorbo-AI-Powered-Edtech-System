import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { LuArrowRight } from 'react-icons/lu';
import { useLanguage } from '../../hooks/useLanguage';
import { Reveal } from './MotionPrimitives';
import { EXPO_OUT } from './motionTokens';
import './QuestionBank.css';

// Exam sources match the real QuestionBank & Battle taxonomies in the client app.
const SOURCE_GROUPS = [
  {
    key: 'eng',
    code: 'ENG',
    tint: 'warm',
    sources: ['BUET', 'CUET', 'KUET', 'RUET', 'MIST', 'IUT', 'BUTEX'],
  },
  {
    key: 'uni',
    code: 'UNI',
    tint: 'slate',
    sources: ['DU', 'RU', 'CU', 'JU', 'SUST', 'GST', 'BUP', 'IBA'],
  },
  {
    key: 'med',
    code: 'MED',
    tint: 'sage',
    sourceKeys: ['mbbs', 'dmc', 'dental'],
  },
  {
    key: 'hsc',
    code: 'HSC',
    tint: 'ochre',
    sourceKeys: [
      'dhaka',
      'rajshahi',
      'chittagong',
      'comilla',
      'sylhet',
      'jessore',
      'barishal',
      'dinajpur',
      'mymensingh',
    ],
  },
];

export default function QuestionBank() {
  const { t } = useLanguage();
  const reduce = useReducedMotion();

  const categories = [
    t('questionbank.hsc'),
    t('questionbank.admission'),
    t('questionbank.college'),
    t('questionbank.custom'),
  ];

  return (
    <section
      className="lp-section lp-section--stone lp-qbank"
      id="questionbank"
      aria-label="Question Bank Sources"
    >
      <div className="lp-container">
        <Reveal>
          <div className="lp-section-head">
            <div>
              <p className="lp-kicker">{t('questionbank.kicker')}</p>
              <h2 className="lp-heading">{t('questionbank.title')}</h2>
            </div>
            <p className="lp-lead">{t('questionbank.subtitle')}</p>
          </div>
        </Reveal>

        <Reveal className="lp-qbank__taxonomy">
          <span className="lp-qbank__taxonomy-label">{t('questionbank.taxonomy_label')}</span>
          <span className="lp-qbank__taxonomy-path lp-mono">
            {t('questionbank.taxonomy_path')}
          </span>
          <span className="lp-qbank__taxonomy-example lp-mono">
            {t('questionbank.taxonomy_example')}
          </span>
        </Reveal>

        <div className="lp-qbank__grid">
          {SOURCE_GROUPS.map((group, idx) => {
            const labels = group.sourceKeys
              ? group.sourceKeys.map((k) => t(`questionbank.src.${k}`))
              : group.sources;
            return (
              <motion.div
                className="lp-qbank__card"
                key={group.key}
                initial={reduce ? false : { opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.16 }}
                transition={{ duration: 0.45, delay: idx * 0.055, ease: EXPO_OUT }}
              >
                <div className="lp-qbank__card-head">
                  <h3 className="lp-qbank__card-title">
                    {t(`questionbank.group_${group.key}_title`)}
                  </h3>
                  <span
                    className={`lp-qbank__card-code lp-qbank__card-code--${group.tint} lp-mono`}
                  >
                    {group.code}
                  </span>
                </div>
                <p className="lp-qbank__card-desc">
                  {t(`questionbank.group_${group.key}_desc`)}
                </p>
                <ul className="lp-qbank__sources">
                  {labels.map((src) => (
                    <li className="lp-qbank__source" key={src}>
                      {src}
                    </li>
                  ))}
                </ul>
              </motion.div>
            );
          })}
        </div>

        <div className="lp-qbank__footer">
          <ul className="lp-qbank__categories">
            {categories.map((cat) => (
              <li className="lp-qbank__category" key={cat}>
                {cat}
              </li>
            ))}
          </ul>

          <Link to="/qbank" className="lp-link">
            <span>{t('questionbank.cta')}</span>
            <LuArrowRight aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
}
