import { Icon, UserGlyph } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 329-383.
export function PodEngineSection() {
  return (
    <section className="sec" id="engine">
      <div className="wrap split s57">
        <div className="col">
          <span className="eyebrow">Better collaboration, intelligently supported</span>
          <h2>The right people. Complementary capabilities. Shared progress.</h2>
          <p className="p">Great projects need more than a group of people. They need people whose skills, goals, availability and contributions work together.</p>
          <p className="p">Ceempod's Intelligent Pod Engine is designed to help recommend and form collaborative teams around project requirements and individual development goals.</p>
          <p className="lbl" style={{ margin: '8px 0 -4px' }}>It considers:</p>
          <ul className="considers">
            <li><span className="tick"><Icon name="check" /></span>Existing and developing skills.</li>
            <li><span className="tick"><Icon name="check" /></span>Project needs and objectives.</li>
            <li><span className="tick"><Icon name="check" /></span>Learning goals and interests.</li>
            <li><span className="tick"><Icon name="check" /></span>Availability and workload.</li>
            <li><span className="tick"><Icon name="check" /></span>Complementary capabilities.</li>
            <li><span className="tick"><Icon name="check" /></span>Opportunities for supported participation.</li>
          </ul>
          <p className="p" style={{ marginTop: '8px' }}>The aim isn't to place everyone into a team and hope for the best.</p>
          <p className="p" style={{ color: '#10152D', fontWeight: '500' }}>It's to help create teams where people can contribute meaningfully, learn from one another and move projects forward.</p>
          <p className="say">Your potential matters, not just your current skill level.</p>
          <div className="btn-row" style={{ marginTop: '8px' }}><a className="btn btn-primary" href="#engine">Discover Intelligent Collaboration <Icon name="arrow" /></a></div>
        </div>
        <div className="mock">
          <div className="mock-h"><span className="dot"></span>Pod composition<span className="sp"></span><span className="illus">Illustrative concept</span></div>
          <div className="mock-b" style={{ gap: '14px' }}>
            <p className="mk">Team coverage</p>
            <div className="cover"><div className="cov">Research</div><div className="cov">Design</div><div className="cov">Front-end</div><div className="cov open">Data · open</div></div>
            <p className="mk" style={{ marginTop: '6px' }}>Suggested teammates</p>
            <div className="rec">
              <span className="av"><UserGlyph /></span>
              <div className="rec-b">
                <div className="rec-t">UX researcher<span className="chip">Complements your skills</span></div>
                <div className="chips"><span className="chip n">Interviewing</span><span className="chip n">Synthesis</span></div>
                <div className="rec-m"><span><Icon name="cal" />Weekday evenings</span><span><Icon name="target" />Fits your goal: User research</span></div>
              </div>
            </div>
            <div className="rec">
              <span className="av a2"><UserGlyph /></span>
              <div className="rec-b">
                <div className="rec-t">Front-end builder<span className="chip a">Learning-goal fit</span></div>
                <div className="chips"><span className="chip n">HTML &amp; CSS</span><span className="chip n">Prototyping</span></div>
                <div className="rec-m"><span><Icon name="cal" />Weekends</span><span><Icon name="target" />Wants to practise: Facilitation</span></div>
              </div>
            </div>
            <div className="rec">
              <span className="av a3"><UserGlyph /></span>
              <div className="rec-b">
                <div className="rec-t">Data analyst<span className="chip">Fills an open need</span></div>
                <div className="chips"><span className="chip n">Surveys</span><span className="chip n">Dashboards</span></div>
                <div className="rec-m"><span><Icon name="cal" />Flexible hours</span><span><Icon name="target" />Supported participation</span></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
