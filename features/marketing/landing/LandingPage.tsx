import { IconSprite } from '@/components/icons/IconSprite';
import { FaqSection } from './FaqSection';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import {
  BeginnerSection, EcosystemSection, EvidenceSection, FinalCtaSection, Hero, HowItWorksSection,
  IntroSection, MembersSection, PathsSection, PodsSection, ProblemSection, ValuesSection, WhySection,
} from './sections';

/**
 * The public landing page. Ported from the Phase 0 static page (legacy/static-landing/index.html), with the same
 * design, class names and stylesheet. Landing integrity (December 2026): the Community, Cross-Pod and AI sections
 * were removed because those features do not exist, and the remaining copy describes only what the app does.
 * A feature that is switched off or not built must not be advertised here.
 */
export function LandingPage() {
  return (
    <div className="lp" id="top">
      <a className="skip-link" href="#main">Skip to main content</a>
      <IconSprite />
      <SiteHeader />
      <main id="main" tabIndex={-1}>
        <Hero />
        <ProblemSection />
        <IntroSection />
        <HowItWorksSection />
        <EcosystemSection />
        <BeginnerSection />
        <PodsSection />
        <EvidenceSection />
        <MembersSection />
        <PathsSection />
        <WhySection />
        <ValuesSection />
        <FinalCtaSection />
        <FaqSection />
      </main>
      <SiteFooter />
    </div>
  );
}
