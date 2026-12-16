import { Icon } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 543-611.
export function PathsSection() {
  return (
    <section className="sec soft" id="paths">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">One ecosystem. Different starting points.</span>
          <h2>Different starting points. Shared experience. Room to grow.</h2>
        </div>
        <div className="aud">
          <article className="card aud-card">
            <span className="ic"><Icon name="book" /></span>
            <h3>For Learners</h3>
            <p className="p">Develop practical skills, take part in shared projects, learn through feedback and build evidence of what you can contribute.</p>
            <a className="tlink" href="https://app.ceempod.com/sign-up">Start Learning <Icon name="arrow" /></a>
          </article>
          <article className="card aud-card">
            <span className="ic"><Icon name="brief" /></span>
            <h3>For Aspiring Professionals</h3>
            <p className="p">Move beyond theory. Experience team responsibilities, communication, coordination, feedback and deliverables while building a record of your contributions.</p>
            <a className="tlink" href="https://app.ceempod.com/sign-up">Build Your Experience <Icon name="arrow" /></a>
          </article>
          <article className="card aud-card">
            <span className="ic"><Icon name="bulb" /></span>
            <h3>For Founders</h3>
            <p className="p">Bring an idea forward, define a shared objective, find complementary collaborators and organise the work needed to move it toward an outcome.</p>
            <a className="tlink" href="https://app.ceempod.com/ventures/apply">Bring Your Idea <Icon name="arrow" /></a>
          </article>
          <article className="card aud-card">
            <span className="ic"><Icon name="users" /></span>
            <h3>For Experienced Contributors</h3>
            <p className="p">Share your expertise, collaborate with emerging contributors, exchange feedback and help teams deliver meaningful work.</p>
            <a className="tlink" href="https://app.ceempod.com/sign-up">Contribute Your Skills <Icon name="arrow" /></a>
          </article>
          <article className="card aud-card wide">
            <div className="gtxt">
              <span className="ic"><Icon name="shield" /></span>
              <h3>For Guild Members</h3>
              <p className="p">The Guild is Ceempod's guidance and governance layer. Its members act within defined permissions, granted by the Guild lead.</p>
            </div>
            <ul className="checks">
              <li><span className="tick"><Icon name="check" /></span>Review evidence of members' work.</li>
              <li><span className="tick"><Icon name="check" /></span>Review venture proposals and give feedback.</li>
              <li><span className="tick"><Icon name="check" /></span>Look into safety reports.</li>
            </ul>
          </article>
        </div>
      </div>
    </section>
  );
}
