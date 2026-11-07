import { Icon, UserGlyph } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 613-641.
export function AiSection() {
  return (
    <section className="sec" id="ai">
      <div className="wrap split">
        <div className="col">
          <span className="eyebrow">Intelligence with purpose</span>
          <h2>AI should help people become more capable—not replace their growth.</h2>
          <p className="lead">Ceempod integrates AI to support the journey from learning to collaboration and practical contribution.</p>
          <p className="p">AI is a support system—not a substitute for human judgment, meaningful work, feedback or demonstrated competence.</p>
          <p className="p" style={{ color: '#10152D', fontWeight: '500' }}>The goal is to make collaboration more accessible, learning more contextual and progress more intentional.</p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <div className="aipanel a">
            <p className="mk">AI can help members:</p>
            <ul className="ailist">
              <li><Icon name="spark" />Understand project requirements.</li>
              <li><Icon name="spark" />Identify relevant skills and learning needs.</li>
              <li><Icon name="spark" />Explore guided learning pathways.</li>
              <li><Icon name="spark" />Prepare for tasks and responsibilities.</li>
              <li><Icon name="spark" />Discover complementary collaborators.</li>
              <li><Icon name="spark" />Reflect on progress and next steps.</li>
            </ul>
          </div>
          <div className="ai-link">A support system—not a substitute for</div>
          <div className="aipanel h">
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}><div className="avs"><span className="av"><UserGlyph /></span><span className="av a2"><UserGlyph /></span><span className="av a3"><UserGlyph /></span></div><p className="mk">People remain in charge of</p></div>
            <div className="chips"><span className="chip big">Human judgment</span><span className="chip big">Meaningful work</span><span className="chip big">Feedback</span><span className="chip big">Demonstrated competence</span></div>
          </div>
        </div>
      </div>
    </section>
  );
}
