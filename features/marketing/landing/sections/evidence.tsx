import { Icon } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 385-408.
export function EvidenceSection() {
  return (
    <section className="sec soft" id="evidence">
      <div className="wrap split s57">
        <div className="col">
          <span className="eyebrow">Learning that leaves evidence</span>
          <h2>Go beyond what you know. Show what you can do.</h2>
          <p className="lead">Knowledge matters. Practical application matters too.</p>
          <p className="p">Ceempod helps connect learning with real contributions so that your development can be reflected in tangible work.</p>
          <p className="p" style={{ color: '#10152D', fontWeight: '500' }}>Your experience should tell a richer story than a list of courses or certificates.</p>
          <p className="say">Participation is a beginning. Demonstrated capability is built through practice, evidence and feedback.</p>
          <div className="btn-row" style={{ marginTop: '8px' }}><a className="btn btn-primary" href="https://app.ceempod.com/sign-up">Build Your Experience <Icon name="arrow" /></a></div>
        </div>
        <div>
          <p className="lbl" style={{ marginBottom: '12px' }}>As you progress, you can build a record of:</p>
          <ul className="evgrid">
            <li className="ev"><span className="ic"><Icon name="up" /></span><h3>Skills you are developing.</h3></li>
            <li className="ev"><span className="ic"><Icon name="target" /></span><h3>Practical exercises you have completed.</h3></li>
            <li className="ev"><span className="ic"><Icon name="layers" /></span><h3>Projects you have contributed to.</h3></li>
            <li className="ev"><span className="ic"><Icon name="file" /></span><h3>Work artifacts and deliverables.</h3></li>
            <li className="ev"><span className="ic"><Icon name="chat" /></span><h3>Feedback from collaborators.</h3></li>
            <li className="ev"><span className="ic"><Icon name="award" /></span><h3>Competencies demonstrated through evidence.</h3></li>
          </ul>
        </div>
      </div>
    </section>
  );
}
