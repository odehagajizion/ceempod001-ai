import { Icon } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 303-327.
export function BeginnerSection() {
  return (
    <section className="sec soft" id="beginner">
      <div className="wrap split top">
        <div className="col">
          <span className="eyebrow">You can start from zero</span>
          <h2>No experience? You still have a place to begin.</h2>
          <p className="lead">You don't have to arrive as an expert to become a valuable contributor.</p>
          <p className="p">Ceempod is designed to help people grow into meaningful participation, not simply reward those who already know how to do everything.</p>
          <p className="p">Start with an interest. Discover what you need to learn. Practise through guided activities. Take on manageable responsibilities, work with others and grow through feedback and support.</p>
          <div className="btn-row" style={{ marginTop: '8px' }}><a className="btn btn-primary" href="https://app.ceempod.com/sign-up">Start Where You Are <Icon name="arrow" /></a></div>
          <p className="say" style={{ fontSize: '16px' }}>You don't have to be ready for everything. You need a place to learn, contribute and grow.</p>
        </div>
        <div>
          <p className="lbl">You could begin by:</p>
          <ul className="path">
            <li className="pstep"><span className="ic"><Icon name="compass" /></span>Researching a problem people experience.</li>
            <li className="pstep"><span className="ic"><Icon name="layers" /></span>Reviewing a prototype and sharing observations.</li>
            <li className="pstep"><span className="ic"><Icon name="file" /></span>Organising project information.</li>
            <li className="pstep"><span className="ic"><Icon name="chat" /></span>Helping document a team's progress.</li>
            <li className="pstep"><span className="ic"><Icon name="target" /></span>Practising a new skill through a guided task.</li>
            <li className="pstep"><span className="ic"><Icon name="flag" /></span>Contributing to a small piece of a larger project.</li>
            <li className="pend">Every meaningful contribution can become a step toward greater capability.</li>
          </ul>
        </div>
      </div>
    </section>
  );
}
