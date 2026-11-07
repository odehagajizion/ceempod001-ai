import { Icon } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 151-175.
export function IntroSection() {
  return (
    <section className="sec" id="intro">
      <div className="wrap split">
        <svg className="venn" viewBox="0 0 520 470" role="img" aria-label="Ceempod connects people, learning and meaningful work">
          <circle cx="260" cy="170" r="130" fill="#4338E8" fillOpacity=".10" stroke="#4338E8" strokeOpacity=".55" strokeWidth="1.5" />
          <circle cx="175" cy="315" r="130" fill="#4338E8" fillOpacity=".10" stroke="#4338E8" strokeOpacity=".55" strokeWidth="1.5" />
          <circle cx="345" cy="315" r="130" fill="#4338E8" fillOpacity=".10" stroke="#4338E8" strokeOpacity=".55" strokeWidth="1.5" />
          <text className="vt" x="260" y="104" textAnchor="middle">People</text>
          <text className="vs" x="260" y="126" textAnchor="middle">complementary skills</text>
          <text className="vt" x="120" y="352" textAnchor="middle">Learning</text>
          <text className="vs" x="120" y="374" textAnchor="middle">guided practice</text>
          <text className="vt" x="400" y="352" textAnchor="middle">Meaningful work</text>
          <text className="vs" x="400" y="374" textAnchor="middle">real projects</text>
          <circle cx="260" cy="262" r="14" fill="#FFB020" />
          <text className="vc" x="260" y="296" textAnchor="middle">Ceempod</text>
        </svg>
        <div className="col">
          <span className="eyebrow">Meet Ceempod</span>
          <h2>An ecosystem where learning meets real-world collaboration.</h2>
          <p className="lead">Ceempod connects people, learning and meaningful work in one collaborative environment.</p>
          <p className="p">Discover projects. Identify the skills you want to develop. Find people with complementary capabilities. Work together, learn through practice, and build a record of your contributions.</p>
          <p className="p">Whether you're developing your first skill, exploring an idea, or contributing to a venture, there's a path to meaningful participation.</p>
          <div className="btn-row" style={{ marginTop: '8px' }}><a className="btn btn-primary" href="#start">Find Your Starting Point <Icon name="arrow" /></a></div>
        </div>
      </div>
    </section>
  );
}
