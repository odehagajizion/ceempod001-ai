import { Icon } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 177-222.
export function HowItWorksSection() {
  return (
    <section className="sec soft" id="how">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">A journey from potential to practical experience</span>
          <h2>Experience the work behind meaningful outcomes.</h2>
        </div>
        <div className="howgrid">
          <div className="ringwrap">
            <svg className="ring" viewBox="0 0 560 440" role="img" aria-label="Seven steps in a cycle around you: Discover, Define, Connect, Learn, Build, Demonstrate, Grow">
              <g stroke="#D9DCF7" strokeWidth="1.5">
                <line x1="280" y1="220" x2="280" y2="70" /><line x1="280" y1="220" x2="397.3" y2="126.5" /><line x1="280" y1="220" x2="426.2" y2="253.4" /><line x1="280" y1="220" x2="345.1" y2="355.1" /><line x1="280" y1="220" x2="214.9" y2="355.1" /><line x1="280" y1="220" x2="133.8" y2="253.4" /><line x1="280" y1="220" x2="162.7" y2="126.5" />
              </g>
              <circle cx="280" cy="220" r="150" fill="none" stroke="#C9CDF8" strokeWidth="2" />
              <circle cx="280" cy="220" r="34" fill="#FFB020" />
              <text className="rg-you" x="280" y="226" textAnchor="middle">You</text>
              <g className="rg-nodes">
                <circle cx="280" cy="70" r="24" fill="#4338E8" /><text className="rg-n" x="280" y="76" textAnchor="middle">1</text>
                <circle cx="397.3" cy="126.5" r="24" fill="#4338E8" /><text className="rg-n" x="397.3" y="132.5" textAnchor="middle">2</text>
                <circle cx="426.2" cy="253.4" r="24" fill="#4338E8" /><text className="rg-n" x="426.2" y="259.4" textAnchor="middle">3</text>
                <circle cx="345.1" cy="355.1" r="24" fill="#4338E8" /><text className="rg-n" x="345.1" y="361.1" textAnchor="middle">4</text>
                <circle cx="214.9" cy="355.1" r="24" fill="#4338E8" /><text className="rg-n" x="214.9" y="361.1" textAnchor="middle">5</text>
                <circle cx="133.8" cy="253.4" r="24" fill="#4338E8" /><text className="rg-n" x="133.8" y="259.4" textAnchor="middle">6</text>
                <circle cx="162.7" cy="126.5" r="24" fill="#4338E8" /><text className="rg-n" x="162.7" y="132.5" textAnchor="middle">7</text>
              </g>
              <text className="rg-lbl" x="280" y="32" textAnchor="middle">Discover</text>
              <text className="rg-lbl" x="432" y="132" textAnchor="start">Define</text>
              <text className="rg-lbl" x="461" y="259" textAnchor="start">Connect</text>
              <text className="rg-lbl" x="345" y="402" textAnchor="middle">Learn</text>
              <text className="rg-lbl" x="215" y="402" textAnchor="middle">Build</text>
              <text className="rg-lbl" x="99" y="259" textAnchor="end">Demonstrate</text>
              <text className="rg-lbl" x="128" y="132" textAnchor="end">Grow</text>
            </svg>
          </div>
          <ol className="steps">
            <li className="step"><span className="n">01</span><div><h3>Discover</h3><p>Start with your interests, goals, current skills and the things you want to explore.</p><p>You don't need a perfect profile or an impressive portfolio. You need a starting point.</p></div></li>
            <li className="step"><span className="n">02</span><div><h3>Define</h3><p>Explore a venture or project, understand its objectives, and discover where your interests and developing capabilities can contribute.</p><p>Have an idea of your own? Bring it forward and begin shaping it.</p></div></li>
            <li className="step"><span className="n">03</span><div><h3>Connect</h3><p>Find people with complementary skills, goals and availability, and understand how different contributions fit a shared objective.</p><p>Ceempod's intelligent collaboration system can help recommend people and form teams around project needs and learning opportunities.</p></div></li>
            <li className="step"><span className="n">04</span><div><h3>Learn</h3><p>Understand the skills required for your role. Access guided learning, practical exercises and support that help you prepare for meaningful contributions.</p></div></li>
            <li className="step"><span className="n">05</span><div><h3>Build</h3><p>Work through agreed tasks and responsibilities. Communicate with your team, share progress, review one another's work and contribute to shared deliverables.</p><p>Experience the coordination, accountability and problem solving that move projects forward.</p></div></li>
            <li className="step"><span className="n">06</span><div><h3>Demonstrate</h3><p>Keep a record of your contributions, work artifacts, feedback and learning progress.</p><p>Make visible what you practised, the responsibilities you took on, what you delivered and what you demonstrated.</p></div></li>
            <li className="step"><span className="n">07</span><div><h3>Grow</h3><p>Use your experience to take on new challenges, deepen your skills, explore opportunities and contribute at greater levels.</p></div></li>
          </ol>
        </div>
        <div className="cta-row"><a className="btn btn-primary" href="https://app.ceempod.com/sign-up">Begin Your Journey <Icon name="arrow" /></a></div>
      </div>
    </section>
  );
}
