import { Icon } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 67-116.
export function Hero() {
  return (
    <section className="hero">
      <div className="wrap hero-grid">
        <div className="hero-copy">
          <span className="eyebrow">Learn · Collaborate · Build · Grow</span>
          <h1>Turn what you want to learn into <span className="ind">what you can build.</span></h1>
          <p className="lead">Ceempod brings people together to develop skills, collaborate on meaningful projects, and build real-world experience—whether you're starting with skills or an idea.</p>
          <p className="p">You don't need to know everything before you begin. Find your learning path, work with complementary people, contribute to real projects, and build evidence of what you can do.</p>
          <div className="btn-row">
            <a className="btn btn-primary" href="#start">Get Started <Icon name="arrow" /></a>
            <a className="btn btn-secondary" href="#how">Explore How It Works</a>
          </div>
          <p className="micro">Start with what you know. Grow through what you do.</p>
        </div>

        <figure className="hv" aria-label="Illustration: a pod of people with complementary skills working around one shared project">
          <div className="hv-box">
            <svg className="hv-svg" viewBox="0 0 560 560" aria-hidden="true">
              <circle cx="280" cy="280" r="186" fill="#F5F6FF" />
              <circle cx="280" cy="280" r="215" fill="none" stroke="#DCDFFB" strokeWidth="2" />
              <circle cx="280" cy="280" r="215" fill="none" stroke="#4338E8" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="386 965" transform="rotate(-90 280 280)" />
              <g transform="translate(280 65)"><circle r="33" fill="#fff" stroke="#FFB020" strokeWidth="3" /><circle r="26" fill="#4338E8" /><circle cy="-6" r="5.5" fill="#fff" /><path d="M-9 11a9 8 0 0 1 18 0z" fill="#fff" /></g>
              <g transform="translate(448.1 146)"><circle r="26" fill="#4338E8" /><circle cy="-6" r="5.5" fill="#fff" /><path d="M-9 11a9 8 0 0 1 18 0z" fill="#fff" /></g>
              <g transform="translate(489.6 327.8)"><circle r="26" fill="#4338E8" /><circle cy="-6" r="5.5" fill="#fff" /><path d="M-9 11a9 8 0 0 1 18 0z" fill="#fff" /></g>
              <g transform="translate(373.3 473.7)"><circle r="26" fill="#4338E8" /><circle cy="-6" r="5.5" fill="#fff" /><path d="M-9 11a9 8 0 0 1 18 0z" fill="#fff" /></g>
              <g transform="translate(186.7 473.7)"><circle r="26" fill="#4338E8" /><circle cy="-6" r="5.5" fill="#fff" /><path d="M-9 11a9 8 0 0 1 18 0z" fill="#fff" /></g>
              <g transform="translate(70.4 327.8)"><circle r="26" fill="#4338E8" /><circle cy="-6" r="5.5" fill="#fff" /><path d="M-9 11a9 8 0 0 1 18 0z" fill="#fff" /></g>
              <g transform="translate(111.9 146)"><circle r="26" fill="#4338E8" /><circle cy="-6" r="5.5" fill="#fff" /><path d="M-9 11a9 8 0 0 1 18 0z" fill="#fff" /></g>
              <text className="hv-lbl" x="280" y="118" textAnchor="middle">You</text>
              <text className="hv-lbl" x="448" y="198" textAnchor="middle">Research</text>
              <text className="hv-lbl" x="490" y="380" textAnchor="middle">Design</text>
              <text className="hv-lbl" x="373" y="526" textAnchor="middle">Front-end</text>
              <text className="hv-lbl" x="187" y="526" textAnchor="middle">Data</text>
              <text className="hv-lbl" x="70" y="380" textAnchor="middle">Writing</text>
              <text className="hv-lbl" x="112" y="198" textAnchor="middle">Strategy</text>
            </svg>
            <div className="mock hv-card">
              <div className="mock-h"><span className="dot"></span>Project overview</div>
              <div className="mock-b">
                <div className="mock-t">Your project</div>
                <div className="task"><span className="st d"><Icon name="check" /></span>Research the problem</div>
                <div className="task"><span className="st p"></span>Review a prototype</div>
                <div className="task hide-m"><span className="st"></span>Organise project info</div>
                <div className="ms"><Icon name="flag" />Next milestone · Prototype review</div>
              </div>
            </div>
          </div>
          <figcaption className="illus">Illustrative preview of the Ceempod experience</figcaption>
        </figure>
      </div>
    </section>
  );
}
