import { Icon, UserGlyph } from '@/components/icons/Icon';
import { STORIES } from '../content/positioning';

// Migrated verbatim from legacy/static-landing/index.html lines 459-489.
export function CommunitySection() {
  return (
    <section className="sec soft" id="community">
      <div className="wrap split s57">
        <div className="col">
          <span className="eyebrow">Grow with people who are building</span>
          <h2>Your next breakthrough might begin with a conversation.</h2>
          <p className="lead">Ceempod brings people together to exchange ideas, share knowledge, ask questions and discover opportunities to collaborate.</p>
          <p className="p">Learn from the experiences of others. Share your progress. Ask for feedback. Discover projects and resources relevant to your interests.</p>
          <p className="p">The community is designed around constructive interaction and meaningful participation, not popularity contests.</p>
          <p className="p" style={{ color: '#10152D', fontWeight: '500' }}>Here, your questions can matter. Your ideas can find collaborators. Your progress can inspire someone else.</p>
          <div className="btn-row" style={{ marginTop: '8px' }}><a className="btn btn-primary" href="#community">Explore the Community <Icon name="arrow" /></a></div>
        </div>
        <div className="mock">
          <div className="mock-h"><span className="dot"></span>Community<span className="sp"></span><span className="illus">Illustrative concept</span></div>
          <div className="tabs"><span className="tab-i on">Questions</span><span className="tab-i">Progress</span><span className="tab-i">Projects</span><span className="tab-i">Resources</span></div>
          <div className="post">
            <div className="post-h"><span className="av"><UserGlyph /></span><div>Learner<small>Asking for help</small></div><span className="chip">Question</span></div>
            <p>How do I structure my first user interview?</p>
            <div className="reply"><span className="av a3" style={{ width: '28px', height: '28px' }}><UserGlyph /></span><div><b>Experienced contributor</b> · Start with one goal and three open questions, then listen for stories rather than opinions.</div></div>
          </div>
          <div className="post">
            <div className="post-h"><span className="av a2"><UserGlyph /></span><div>Pod member<small>Sharing progress</small></div><span className="chip a">Progress</span></div>
            <p>We shared our first prototype and would value your observations.</p>
            <div className="post-f"><span><Icon name="chat" />Give feedback</span><span><Icon name="layers" />View project</span></div>
          </div>
          <div className="post">
            <div className="post-h"><span className="av a4"><UserGlyph /></span><div>Founder<small>Looking for collaborators</small></div><span className="chip n">Project</span></div>
            <p>Looking for a front-end builder and a researcher to help shape an early idea.</p>
          </div>
        </div>
      </div>
      <div className="wrap">
        <div className="sub" id="stories">
          <div className="sub-head">
            <span className="eyebrow">Coming after our validation stage</span>
            <h3>The work deserves to be seen. So do the people behind it.</h3>
            <p className="p">Skills open doors, and stories help people walk through them. Once we have validated Ceempod with our first members, we will tell the stories of this ecosystem on screen, on record and in person.</p>
          </div>
          <ul className="stories">
            {STORIES.map((x) => (
              <li key={x.title} className="ev"><span className="ic"><Icon name={x.icon} /></span><h4>{x.title}</h4><p className="sm">{x.text}</p></li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
