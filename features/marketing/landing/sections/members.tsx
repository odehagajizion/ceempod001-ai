import { Icon, UserGlyph } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 410-457.
export function MembersSection() {
  return (
    <section className="sec" id="members">
      <div className="wrap split s75 rev">
        <div className="mock">
          <div className="mock-h"><span className="dot"></span>Member profile<span className="sp"></span><span className="illus">Illustrative concept</span></div>
          <div className="mock-b" style={{ gap: '16px' }}>
            <div className="prof-top">
              <span className="av lg"><UserGlyph /></span>
              <div><div className="mock-t">Your name</div><div className="note">Your journey, in your own words</div></div>
            </div>
            <div className="chips"><span className="chip o">Interested in: Community health</span><span className="chip o">Learning: Prototyping</span></div>
            <div className="prof-grid">
              <div className="pbox">
                <p className="mk">Skills</p>
                <div className="skill"><div className="skill-r">User research<small>Demonstrated</small></div><div className="seg"><i className="on"></i><i className="on"></i><i className="on"></i></div></div>
                <div className="skill"><div className="skill-r">Prototyping<small>Practising</small></div><div className="seg"><i className="on"></i><i className="on"></i><i></i></div></div>
                <div className="skill"><div className="skill-r">Facilitation<small>Exploring</small></div><div className="seg"><i className="on"></i><i></i><i></i></div></div>
              </div>
              <div className="pbox">
                <p className="mk">Contributions</p>
                <ul className="tl">
                  <li><span className="ic"><Icon name="file" /></span><div>Interview summary<small>Work artefact</small></div></li>
                  <li><span className="ic"><Icon name="chat" /></span><div>Prototype review notes<small>Feedback received</small></div></li>
                  <li><span className="ic"><Icon name="award" /></span><div>Learning goal finished<small>Reviewed evidence</small></div></li>
                </ul>
              </div>
            </div>
            <div className="ms" style={{ background: '#ECEDFE', color: '#3328CB' }}><Icon name="up" style={{ color: '#4338E8' }} />Ready to grow next · Data analysis</div>
          </div>
        </div>
        <div className="col">
          <span className="eyebrow">Your growth, made visible</span>
          <h2>Build a profile that reflects your journey, not just your CV.</h2>
          <p className="lead">Your Ceempod profile can evolve as you do.</p>
          <p className="p">Share your interests, the skills you are building or can contribute, and reviewed evidence of your work. Every part stays private until you choose who can see it.</p>
          <p className="p">Whether you're starting out or building on years of experience, your profile can help others understand:</p>
          <ul className="checks">
            <li><span className="tick"><Icon name="check" /></span>What you're interested in.</li>
            <li><span className="tick"><Icon name="check" /></span>What you're learning.</li>
            <li><span className="tick"><Icon name="check" /></span>What you can contribute.</li>
            <li><span className="tick"><Icon name="check" /></span>What you've worked on.</li>
            <li><span className="tick"><Icon name="check" /></span>What you've demonstrated.</li>
            <li><span className="tick"><Icon name="check" /></span>Where you're ready to grow next.</li>
          </ul>
          <p className="p" style={{ color: '#10152D', fontWeight: '500' }}>Your journey is more than a title. It's the work you do and the capabilities you develop along the way.</p>
          <div className="btn-row" style={{ marginTop: '8px' }}><a className="btn btn-primary" href="https://app.ceempod.com/sign-up">Create Your Profile <Icon name="arrow" /></a></div>
        </div>
      </div>
    </section>
  );
}
