import { Icon } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 151-175.
export function IntroSection() {
  return (
    <section className="sec" id="intro">
      <div className="wrap split">
        <svg className="venn" viewBox="0 0 520 470" role="img" aria-label="Ceempod connects people, capabilities and meaningful work">
          <circle cx="260" cy="170" r="130" fill="#4338E8" fillOpacity=".10" stroke="#4338E8" strokeOpacity=".55" strokeWidth="1.5" />
          <circle cx="175" cy="315" r="130" fill="#4338E8" fillOpacity=".10" stroke="#4338E8" strokeOpacity=".55" strokeWidth="1.5" />
          <circle cx="345" cy="315" r="130" fill="#4338E8" fillOpacity=".10" stroke="#4338E8" strokeOpacity=".55" strokeWidth="1.5" />
          <text className="vt" x="260" y="104" textAnchor="middle">People</text>
          <text className="vs" x="260" y="126" textAnchor="middle">complementary skills</text>
          <text className="vt" x="120" y="352" textAnchor="middle">Learning</text>
          <text className="vs" x="120" y="374" textAnchor="middle">practice and evidence</text>
          <text className="vt" x="400" y="352" textAnchor="middle">Meaningful work</text>
          <text className="vs" x="400" y="374" textAnchor="middle">real projects</text>
          <circle cx="260" cy="262" r="14" fill="#FFB020" />
          <text className="vc" x="260" y="296" textAnchor="middle">Ceempod</text>
        </svg>
        <div className="col">
          <span className="eyebrow">Meet Ceempod · A professional experience and collaboration ecosystem</span>
          <h2>An environment to experience what it means to work, contribute and build together.</h2>
          <p className="lead">Ceempod connects people, skills, ideas, projects and organisations in one environment for practical, collaborative experience.</p>
          <p className="p">Work with people who bring complementary capabilities. Understand shared goals, take on responsibilities, coordinate tasks, exchange feedback and contribute to tangible project outcomes.</p>
          <p className="p">Whether you're developing your first capability, exploring an idea or contributing to a venture, Ceempod gives you room to learn by doing and grow through meaningful participation.</p>
          <div className="btn-row" style={{ marginTop: '8px' }}><a className="btn btn-primary" href="https://app.ceempod.com/sign-up">Find Your Starting Point <Icon name="arrow" /></a></div>
        </div>
      </div>
    </section>
  );
}
