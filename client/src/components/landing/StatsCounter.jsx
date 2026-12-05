import { motion, useReducedMotion } from 'framer-motion';
import { useLanguage } from '../../hooks/useLanguage';
import { EXPO_OUT } from './motionTokens';
import './StatsCounter.css';

const PLATFORM_SCOPE = [
  { key: 'tracks', value: '5' },
  { key: 'ai', value: '4' },
  { key: 'battle', value: '4' },
  { key: 'elo', value: '8' },
];

export default function StatsCounter() {
  const { t } = useLanguage();
  const reduce = useReducedMotion();

  return (
    <section
      className="lp-scope"
      id="stats"
      aria-label="TopKorbo Platform Statistics"
    >
      <div className="lp-container">
        <dl className="lp-scope__grid">
          {PLATFORM_SCOPE.map(({ key, value }, idx) => (
            <motion.div
              className="lp-scope__item"
              key={key}
              initial={reduce ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.44, delay: idx * 0.05, ease: EXPO_OUT }}
            >
              <dt className="lp-scope__label">{t(`stats.${key}_label`)}</dt>
              <dd className="lp-scope__value lp-num">{value}</dd>
              <dd className="lp-scope__detail">{t(`stats.${key}_detail`)}</dd>
            </motion.div>
          ))}
        </dl>
      </div>
    </section>
  );
}
