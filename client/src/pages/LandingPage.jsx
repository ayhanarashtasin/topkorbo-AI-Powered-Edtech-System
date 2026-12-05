import '../components/landing/landing.css';
import { ScrollProgressBar } from '../components/landing/MotionPrimitives';
import HeroSection from '../components/landing/HeroSection';
import StatsCounter from '../components/landing/StatsCounter';
import FeaturesGrid from '../components/landing/FeaturesGrid';
import ArenaShowcase from '../components/landing/ArenaShowcase';
import AISection from '../components/landing/AISection';
import BattleArena from '../components/landing/BattleArena';
import MentorSection from '../components/landing/MentorSection';
import AnalyticsPreview from '../components/landing/AnalyticsPreview';
import QuestionBank from '../components/landing/QuestionBank';
import CTASection from '../components/landing/CTASection';

export default function LandingPage() {
  return (
    <main id="main-content" className="lp">
      <ScrollProgressBar />
      <HeroSection />
      <StatsCounter />
      <FeaturesGrid />
      <ArenaShowcase />
      <AISection />
      <BattleArena />
      <MentorSection />
      <AnalyticsPreview />
      <QuestionBank />
      <CTASection />
    </main>
  );
}
