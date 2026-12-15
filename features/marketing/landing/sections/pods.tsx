import { Icon } from '@/components/icons/Icon';

/**
 * How Pods form. Replaces the Phase 0 "Intelligent Pod Engine" section, following the approved E3 decisions: the
 * Founder decides, nobody is placed in a team, and Pod suggestions are not mentioned while their master switch is
 * off (R-19; docs/phase2/E3C_FAIRNESS_REVIEW.md has the draft wording for when it is turned on).
 */
export function PodsSection() {
  return (
    <section className="sec" id="pods">
      <div className="wrap split s57">
        <div className="col">
          <span className="eyebrow">Small teams. Shared progress.</span>
          <h2>Pods built around people.</h2>
          <p className="lead">A Pod is a small team of 3 to 6 people working toward a shared objective.</p>
          <p className="p">Browse Pods by focus skill and weekly time, and ask to join with a short note. The Pod's Founder always decides who joins.</p>
          <p className="lbl" style={{ margin: '8px 0 -4px' }}>In a Pod, you can:</p>
          <ul className="considers">
            <li><span className="tick"><Icon name="check" /></span>Agree on a shared purpose.</li>
            <li><span className="tick"><Icon name="check" /></span>Take on tasks and responsibilities.</li>
            <li><span className="tick"><Icon name="check" /></span>Share weekly check-ins.</li>
            <li><span className="tick"><Icon name="check" /></span>Message your Pod and its members.</li>
          </ul>
          <p className="say">Your potential matters, not just your current skill level.</p>
          <div className="btn-row" style={{ marginTop: '8px' }}><a className="btn btn-primary" href="https://app.ceempod.com/discover">Find a Pod <Icon name="arrow" /></a></div>
        </div>
        <div className="mock">
          <div className="mock-h"><span className="dot"></span>Discover Pods<span className="sp"></span><span className="illus">Illustrative example</span></div>
          <div className="mock-b" style={{ gap: '14px' }}>
            <div className="rec">
              <div className="rec-b">
                <div className="rec-t">Community health research<span className="chip">2 of 5 seats open</span></div>
                <div className="chips"><span className="chip n">Research</span><span className="chip n">Writing</span></div>
                <div className="rec-m"><span><Icon name="cal" />3 to 6 hours a week</span><span><Icon name="chat" />A weekly check-in</span></div>
              </div>
            </div>
            <div className="rec">
              <div className="rec-b">
                <div className="rec-t">Study planner prototype<span className="chip">1 of 4 seats open</span></div>
                <div className="chips"><span className="chip n">Design</span><span className="chip n">Front-end</span></div>
                <div className="rec-m"><span><Icon name="cal" />Under 3 hours a week</span><span><Icon name="chat" />Mostly in our own time</span></div>
              </div>
            </div>
            <div className="ms"><Icon name="flag" />You asked to join. The Founder decides.</div>
          </div>
        </div>
      </div>
    </section>
  );
}
