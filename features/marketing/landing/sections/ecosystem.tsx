import { Icon, UserGlyph } from '@/components/icons/Icon';
import { CONNECTIONS, DISCIPLINES } from '../content/positioning';

// Migrated verbatim from legacy/static-landing/index.html lines 224-301.
export function EcosystemSection() {
  return (
    <section className="sec" id="ecosystem">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">Two systems working together</span>
          <h2>Grow your capabilities. Put them to work.</h2>
          <p className="lead">Two connected systems create a continuous path: develop your capabilities, then put them into practice with others.</p>
        </div>
        <div className="sys">
          <article className="card sys-card">
            <span className="ic"><Icon name="book" /></span>
            <h3>Capability Building System</h3>
            <p className="sys-tag">Build the capability to take part.</p>
            <p className="p">Develop skills and confidence by setting a goal, practising, and getting feedback on evidence of your work.</p>
            <ul className="checks">
              <li><span className="tick"><Icon name="check" /></span>Choose a skill that matters to you and your goals.</li>
              <li><span className="tick"><Icon name="check" /></span>Be clear about your starting point: Exploring, Practising or Demonstrated.</li>
              <li><span className="tick"><Icon name="check" /></span>Work on one learning goal at a time.</li>
              <li><span className="tick"><Icon name="check" /></span>Practise through real project tasks.</li>
              <li><span className="tick"><Icon name="check" /></span>Save evidence of your work and receive feedback from a reviewer.</li>
              <li><span className="tick"><Icon name="check" /></span>Develop toward demonstrated competence.</li>
            </ul>
            <a className="tlink" href="https://app.ceempod.com/sign-up">Start Developing a Capability <Icon name="arrow" /></a>
            <div className="cbox">
              <div className="mock">
                <div className="mock-h"><span className="dot"></span>Learning goal<span className="sp"></span><span className="illus">Illustrative concept</span></div>
                <div className="mock-b">
                  <div className="mock-t">Goal: Plan and run a user interview</div>
                  <div className="task"><span className="st d"><Icon name="check" /></span>Interview plan · Reviewed</div>
                  <div className="task"><span className="st p"></span>Interview notes · In review</div>
                  <div className="task"><span className="st"></span>Summary of findings · Draft</div>
                  <div className="ms" style={{ background: '#ECEDFE', color: '#3328CB' }}><Icon name="file" style={{ color: '#4338E8' }} />Feedback from a reviewer · Interview plan</div>
                </div>
              </div>
            </div>
          </article>

          <div className="sys-join" aria-hidden="true"><span><Icon name="swap" /></span></div>

          <article className="card sys-card">
            <span className="ic"><Icon name="layers" /></span>
            <h3>Venture Building System</h3>
            <p className="sys-tag">Experience coordinated work toward shared outcomes.</p>
            <p className="p">A collaborative environment where people work toward shared project and venture objectives, with responsibilities, tasks and deliverables.</p>
            <ul className="checks">
              <li><span className="tick"><Icon name="check" /></span>Discover Pods working on meaningful projects.</li>
              <li><span className="tick"><Icon name="check" /></span>Shape ideas into defined objectives.</li>
              <li><span className="tick"><Icon name="check" /></span>Start a Pod and decide who joins.</li>
              <li><span className="tick"><Icon name="check" /></span>Agree on tasks, responsibilities and ways of working.</li>
              <li><span className="tick"><Icon name="check" /></span>Coordinate work through tasks, messages and weekly check-ins.</li>
              <li><span className="tick"><Icon name="check" /></span>Produce work, outcomes and contribution evidence.</li>
            </ul>
            <a className="tlink" href="https://app.ceempod.com/ventures/apply">Propose a Venture <Icon name="arrow" /></a>
            <div className="cbox">
              <div className="mock">
                <div className="mock-h"><span className="dot"></span>Project overview<span className="sp"></span><span className="illus">Illustrative concept</span></div>
                <div className="mock-b">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
                    <div className="mock-t">Your venture</div>
                    <div className="avs" role="img" aria-label="Pod members"><span className="av"><UserGlyph /></span><span className="av a2"><UserGlyph /></span><span className="av a3"><UserGlyph /></span><span className="av a4"><UserGlyph /></span></div>
                  </div>
                  <div className="kb">
                    <div className="kb-col"><div className="kb-t">To do</div><div className="kb-c">Draft interview guide</div></div>
                    <div className="kb-col"><div className="kb-t">In progress</div><div className="kb-c hl">Prototype review</div><div className="kb-c">Research summary</div></div>
                    <div className="kb-col"><div className="kb-t">Done</div><div className="kb-c">Define project goal</div></div>
                  </div>
                  <div className="ms"><Icon name="flag" />Check-in · First prototype shared</div>
                </div>
              </div>
            </div>
          </article>
        </div>
        <div className="sysay"><p className="say">Your learning can strengthen your contribution. Your contribution can deepen your learning.</p></div>
        <div className="sub" id="connected">
          <div className="sub-head">
            <h3>How people, projects and organisations connect</h3>
            <p className="p">Every part of the ecosystem gives the others something to build on.</p>
          </div>
          <ol className="flow">
            {CONNECTIONS.map((c) => (
              <li key={c.title}><span className="ic"><Icon name={c.icon} /></span><p><b>{c.title}</b> {c.text}</p></li>
            ))}
          </ol>
        </div>
        <div className="sub disc">
          <div className="sub-head">
            <h3>Every discipline has a place here</h3>
            <p className="p">Good work takes more than technology. It takes people who can plan, budget, research, tell the story and bring a team together.</p>
          </div>
          <ul className="chips">
            {DISCIPLINES.map((d) => <li key={d} className="chip big">{d}</li>)}
          </ul>
        </div>
      </div>
    </section>
  );
}
