import { IconSprite } from '@/components/icons/IconSprite';
import { FaqSection } from './FaqSection';
import { SiteFooter } from './SiteFooter';
import { SiteHeader } from './SiteHeader';
import {
  AccountsSection, AiSection, BeginnerSection, CommunitySection, CrossPodSection, EcosystemSection, EvidenceSection,
  FinalCtaSection, Hero, HowItWorksSection, IntroSection, MembersSection, PathsSection,
  PodEngineSection, ProblemSection, ValuesSection, WhySection,
} from './sections';

/**
 * The public landing page, a 1:1 port of the Phase 0 static page (legacy/static-landing/index.html).
 * Section order, ids and class names are unchanged so styles/landing.css applies as before. Added since, without moving
 * anything: AccountsSection (Individual and Organisation), and the connection, journey and stories blocks inside the
 * ecosystem, why and community sections (content/positioning.ts).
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
        <AccountsSection />
        <HowItWorksSection />
        <EcosystemSection />
        <BeginnerSection />
        <PodEngineSection />
        <EvidenceSection />
        <MembersSection />
        <CommunitySection />
        <CrossPodSection />
        <PathsSection />
        <AiSection />
        <WhySection />
        <ValuesSection />
        <FinalCtaSection />
        <FaqSection />
      </main>
      <SiteFooter />
    </div>
  );
}
