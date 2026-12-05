import { motion, useReducedMotion, useScroll, useSpring } from 'framer-motion';
import { EXPO_OUT } from './motionTokens';

export function Reveal({ children, delay = 0, y = 18, className = '', amount = 0.14 }) {
  const reduce = useReducedMotion();

  if (reduce) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount }}
      transition={{ duration: 0.52, delay, ease: EXPO_OUT }}
    >
      {children}
    </motion.div>
  );
}

export function ScrollProgressBar() {
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 260,
    damping: 32,
    restDelta: 0.001,
  });

  if (reduce) return null;

  return (
    <motion.div
      className="lp-scroll-progress"
      style={{ scaleX }}
      aria-hidden="true"
    />
  );
}
