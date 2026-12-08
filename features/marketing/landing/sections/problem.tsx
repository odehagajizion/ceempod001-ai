import { Icon } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 118-149.
export function ProblemSection() {
  return (
    <section className="sec soft" id="problem">
      <div className="wrap">
        <div className="split s57 top">
          <div className="col">
            <span className="eyebrow">The gap between learning and doing</span>
            <h2>You can learn a skill. But where do you go to use it?</h2>
            <p className="p">Learning is everywhere. Opportunities to apply what you've learned are not always easy to find.</p>
            <div className="gapviz" aria-hidden="true"><span className="gv-node">Learning</span><span className="gv-gap"><i></i><b>?</b><i></i></span><span className="gv-node gv-do">Doing</span></div>
          </div>
          <div>
            <p className="lbl">You might be:</p>
            <ul className="pains">
              <li className="pain"><span className="ic"><Icon name="book" /></span><p>Learning a new skill but struggling to gain practical experience.</p></li>
              <li className="pain"><span className="ic"><Icon name="layers" /></span><p>Interested in building something but missing the people or capabilities to make it happen.</p></li>
              <li className="pain"><span className="ic"><Icon name="compass" /></span><p>A beginner who wants to contribute but doesn't know where to start.</p></li>
              <li className="pain"><span className="ic"><Icon name="grad" /></span><p>A graduate trying to move beyond certificates and demonstrate what you can actually do.</p></li>
              <li className="pain"><span className="ic"><Icon name="bulb" /></span><p>A founder with an idea who needs complementary people to bring it to life.</p></li>
            </ul>
          </div>
        </div>
        <div className="bridge">
          <div className="col" style={{ gap: '16px' }}>
            <p className="p">The missing piece isn't always another course, another certificate, or another opportunity to apply.</p>
            <p className="p" style={{ color: '#10152D', fontWeight: '500' }}>Sometimes, it's the right environment to learn by doing, with people who are growing alongside you.</p>
          </div>
          <div className="bridge-big">
            <span>That's where Ceempod comes in.</span>
            <a className="go" href="#ecosystem" aria-label="Continue to meet Ceempod"><Icon name="arrow" /></a>
          </div>
        </div>
      </div>
    </section>
  );
}
