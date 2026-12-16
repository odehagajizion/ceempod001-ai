import { Icon } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 643-658.
export function WhySection() {
  return (
    <section className="sec" id="why">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">Built around meaningful progress</span>
          <h2>More than learning. More than collaboration.</h2>
        </div>
        <div className="why">
          <article className="card"><span className="ic"><Icon name="target" /></span><div><h3>Learn through application</h3><p className="p" style={{ marginTop: '8px' }}>Connect learning goals with real project work.</p></div></article>
          <article className="card"><span className="ic"><Icon name="users" /></span><div><h3>Find people to build with</h3><p className="p" style={{ marginTop: '8px' }}>Browse Pods by focus skill and weekly time, or start your own.</p></div></article>
          <article className="card"><span className="ic"><Icon name="up" /></span><div><h3>Grow from your starting point</h3><p className="p" style={{ marginTop: '8px' }}>Develop capabilities through practice, evidence and feedback.</p></div></article>
          <article className="card"><span className="ic"><Icon name="flag" /></span><div><h3>Contribute to meaningful work</h3><p className="p" style={{ marginTop: '8px' }}>Participate in projects where your effort can create tangible outcomes.</p></div></article>
          <article className="card"><span className="ic"><Icon name="file" /></span><div><h3>Build evidence of your growth</h3><p className="p" style={{ marginTop: '8px' }}>Document contributions, work artifacts and demonstrated capabilities.</p></div></article>
          <article className="card"><span className="ic"><Icon name="globe" /></span><div><h3>Become part of a wider ecosystem</h3><p className="p" style={{ marginTop: '8px' }}>Learners, founders and experienced contributors start from one account, in one place.</p></div></article>
        </div>
      </div>
    </section>
  );
}
