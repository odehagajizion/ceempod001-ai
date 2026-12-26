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
          <span className="eyebrow">Meet Ceempod · People, Pods, projects and organisations</span>
          <h2>A shared environment for learning through practical work.</h2>
          <p className="lead">Ceempod is an ecosystem where people develop skills by working together on real projects and shared objectives.</p>
          <p className="p"><b>A Pod is a small collaborative team formed around a shared project or goal.</b> Members bring different skills, agree responsibilities, coordinate tasks and work towards an outcome together.</p>
          <p className="p">The work can involve technology, business, finance, communications, research, creative practice, operations and more. You can begin as a Learner, contribute as a Builder, or do both.</p>
          <div className="btn-row" style={{ marginTop: '8px' }}><a className="btn btn-primary" href="#how">See How It Works <Icon name="arrow" /></a></div>
        </div>
      </div>
    </section>
  );
}
