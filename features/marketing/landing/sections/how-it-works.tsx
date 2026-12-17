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
            <li className="step"><span className="n">02</span><div><h3>Define</h3><p>Find a Pod whose purpose interests you, and see where your interests and developing capabilities can contribute.</p><p>Have an idea of your own? Start a Pod around it, or propose a venture for the Guild to review.</p></div></li>
            <li className="step"><span className="n">03</span><div><h3>Connect</h3><p>Browse open Pods by focus skill and weekly time, and ask to join with a short note. The Pod's Founder decides.</p><p>Or start a Pod of your own, bring different capabilities together and choose who joins.</p></div></li>
            <li className="step"><span className="n">04</span><div><h3>Learn</h3><p>Set one learning goal at a time, with the skill you want to build and why it matters to you. Practise it, and save evidence of your work as you go.</p></div></li>
            <li className="step"><span className="n">05</span><div><h3>Build</h3><p>Work through agreed tasks and responsibilities. Message your team, share weekly check-ins and move tasks from to do, through review, to done.</p><p>Experience the coordination, accountability and problem solving that move projects forward.</p></div></li>
            <li className="step"><span className="n">06</span><div><h3>Demonstrate</h3><p>Keep evidence of your work against your learning goals, and receive a reviewer's feedback on it.</p><p>Make visible what you practised, the responsibilities you took on, what you delivered and what you demonstrated.</p></div></li>
            <li className="step"><span className="n">07</span><div><h3>Grow</h3><p>Use your experience to take on new challenges, deepen your skills, explore opportunities and contribute at greater levels.</p></div></li>
          </ol>
        </div>
        <div className="cta-row"><a className="btn btn-primary" href="https://app.ceempod.com/sign-up">Begin Your Journey <Icon name="arrow" /></a></div>
      </div>
    </section>
  );
}
