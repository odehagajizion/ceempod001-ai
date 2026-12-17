import { Icon } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 543-611.
export function PathsSection() {
  return (
    <section className="sec soft" id="paths">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">Ways to take part as an Individual</span>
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
            <a className="tlink" href="https://app.ceempod.com/sign-up">Bring Your Idea <Icon name="arrow" /></a>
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
              <p className="p">Review evidence of members' work, give feedback on venture proposals, look into safety reports and help strengthen the quality of the Ceempod ecosystem.</p>
              <a className="tlink" href="#faq">Read About the Guild <Icon name="arrow" /></a>
            </div>
            <div className="mock">
              <div className="mock-h"><span className="dot"></span>Guild command centre<span className="sp"></span><span className="illus">Future concept</span></div>
              <div className="mock-b" style={{ padding: '12px' }}>
                <div className="gd">
                  <div className="gt">
                    <p className="mk">Member overview</p>
                    <div className="stack-bar" aria-hidden="true"><i style={{ width: '34%', background: '#D9DBFB' }}></i><i style={{ width: '38%', background: '#8C85F2' }}></i><i style={{ width: '28%', background: '#4338E8' }}></i></div>
                    <div className="legend"><span>Starting</span><span>Practising</span><span>Contributing</span></div>
                  </div>
                  <div className="gt">
                    <p className="mk">Pod health</p>
                    <div className="ph"><span className="dot" style={{ background: '#4338E8' }}></span>Pod A<span className="chip">On track</span></div>
                    <div className="ph"><span className="dot"></span>Pod B<span className="chip a">Needs support</span></div>
                    <div className="ph"><span className="dot" style={{ background: '#4338E8' }}></span>Pod C<span className="chip">On track</span></div>
                  </div>
                  <div className="gt">
                    <p className="mk">Participation</p>
                    <div className="cols" aria-hidden="true"><i style={{ height: '40%' }}></i><i style={{ height: '55%' }}></i><i style={{ height: '48%' }}></i><i style={{ height: '70%' }} className="on"></i><i style={{ height: '62%' }} className="on"></i><i style={{ height: '84%' }} className="on"></i><i style={{ height: '76%' }} className="on"></i></div>
                  </div>
                  <div className="gt">
                    <p className="mk">Progress</p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}><span className="legend"><span>Learning progression</span></span><div className="bar"><i style={{ width: '66%' }}></i></div></div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}><span className="legend"><span>Project progress</span></span><div className="bar"><i style={{ width: '44%' }}></i></div></div>
                  </div>
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
