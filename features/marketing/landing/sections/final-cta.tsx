import { Icon } from '@/components/icons/Icon';
import { RegistrationNote } from '../RegistrationNote';

// Migrated verbatim from legacy/static-landing/index.html lines 678-707.
export function FinalCtaSection() {
  return (
    <section className="sec soft" id="start">
      <div className="wrap">
        <div className="cta on-ind">
          <div className="col" style={{ gap: '20px' }}>
            <span className="eyebrow">Your next chapter starts here</span>
            <h2>Turn what you know into experience you can demonstrate.</h2>
            <p className="lead">You don't need to have everything figured out.</p>
            <p className="p">Start with your interests. Develop your capabilities. Find your people. Take on responsibilities, contribute to shared work and build something meaningful together.</p>
            <p className="p" style={{ color: '#fff', fontWeight: '600' }}>Let your contributions become evidence of what you can do.</p>
            <div className="btn-row" style={{ marginTop: '8px' }}>
              <a className="btn btn-light" href="https://app.ceempod.com/sign-up">Get Started with Ceempod <Icon name="arrow" /></a>
              <a className="btn btn-outline-w" href="#how">Explore How It Works</a>
            </div>
            <RegistrationNote />
            <p className="p">Here for a company, startup, NGO or institution? <a className="ulink" href="#join">See how organisations take part</a>.</p>
            <p className="micro">Start where you are. Experience what you can become.</p>
          </div>
          <svg className="cta-art" viewBox="0 0 380 380" aria-hidden="true">
            <circle cx="190" cy="190" r="140" fill="none" stroke="#fff" strokeOpacity=".28" strokeWidth="2" />
            <circle cx="190" cy="190" r="96" fill="none" stroke="#fff" strokeOpacity=".14" strokeWidth="1.5" />
            <circle cx="190" cy="50" r="22" fill="#fff" fillOpacity=".26" />
            <circle cx="301.9" cy="101.9" r="22" fill="#fff" fillOpacity=".38" />
            <circle cx="329.6" cy="212.2" r="22" fill="#fff" fillOpacity=".5" />
            <circle cx="250.7" cy="311.2" r="22" fill="#fff" fillOpacity=".62" />
            <circle cx="129.3" cy="311.2" r="22" fill="#fff" fillOpacity=".74" />
            <circle cx="50.4" cy="212.2" r="22" fill="#fff" fillOpacity=".87" />
            <circle cx="78.1" cy="101.9" r="22" fill="#fff" />
            <circle cx="190" cy="190" r="40" fill="#FFB020" />
          </svg>
        </div>
      </div>
    </section>
  );
}
