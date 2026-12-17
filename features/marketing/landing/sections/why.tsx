import { Icon } from '@/components/icons/Icon';
import { JOURNEY } from '../content/positioning';

// Migrated verbatim from legacy/static-landing/index.html lines 643-658.
export function WhySection() {
  return (
    <section className="sec soft" id="why">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">Built around meaningful progress</span>
          <h2>More than learning. More than collaboration.</h2>
        </div>
        <div className="why">
          <article className="card"><span className="ic"><Icon name="target" /></span><div><h3>Learn through application</h3><p className="p" style={{ marginTop: '8px' }}>Connect learning goals with real project work.</p></div></article>
          <article className="card"><span className="ic"><Icon name="users" /></span><div><h3>Find complementary people</h3><p className="p" style={{ marginTop: '8px' }}>Browse Pods by focus skill and weekly time, or start your own.</p></div></article>
          <article className="card"><span className="ic"><Icon name="up" /></span><div><h3>Grow from your starting point</h3><p className="p" style={{ marginTop: '8px' }}>Develop capabilities through practice, evidence and feedback.</p></div></article>
          <article className="card"><span className="ic"><Icon name="flag" /></span><div><h3>Contribute to meaningful work</h3><p className="p" style={{ marginTop: '8px' }}>Participate in projects where your effort can create tangible outcomes.</p></div></article>
          <article className="card"><span className="ic"><Icon name="file" /></span><div><h3>Build evidence of your growth</h3><p className="p" style={{ marginTop: '8px' }}>Document contributions, work artefacts and demonstrated capabilities.</p></div></article>
          <article className="card"><span className="ic"><Icon name="globe" /></span><div><h3>Become part of a wider ecosystem</h3><p className="p" style={{ marginTop: '8px' }}>Learners, builders and founders share one place, with organisation tools arriving in stages.</p></div></article>
        </div>
        <div className="sub" id="journey">
          <div className="sub-head">
            <span className="eyebrow">A journey that continues</span>
            <h3>You don't graduate from Ceempod. You grow through it, and help others grow along the way.</h3>
            <p className="p">You can keep learning, building, leading and supporting others throughout your professional life. What you need from the ecosystem changes, and so does what you can give back.</p>
          </div>
          <ol className="journey">
            {JOURNEY.map((j, i) => (
              <li key={j.title}><span className="n" aria-hidden="true">{i + 1}</span><h4>{j.title}</h4><p className="sm">{j.text}</p></li>
            ))}
          </ol>
          <p className="note">These stages describe how people develop. They are not account types, access levels, qualifications or automatic stages, and you can move between them freely.</p>
        </div>
      </div>
    </section>
  );
}
