import { Icon } from '@/components/icons/Icon';

// Migrated verbatim from legacy/static-landing/index.html lines 491-541.
export function CrossPodSection() {
  return (
    <section className="sec" id="crosspod">
      <div className="wrap">
        <div className="sec-head">
          <span className="eyebrow">Future vision · Connected by opportunity</span>
          <h2>Your team doesn't have to build alone.</h2>
          <p className="lead">Sometimes the people who can help your project move forward are working in another team.</p>
        </div>

        <svg className="xp xp-wide" viewBox="0 0 1000 330" role="img" aria-label="Three pods connected by shared knowledge, peer feedback, mentorship, complementary expertise and joint project opportunities">
          <path d="M150 112 Q500 -30 850 112" fill="none" stroke="#FFB020" strokeWidth="2" strokeDasharray="6 6" />
          <g stroke="#B3B8F4" strokeWidth="2" strokeDasharray="6 6" fill="none"><path d="M232 175H418" /><path d="M232 205H418" /><path d="M582 175H768" /><path d="M582 205H768" /></g>
          <use href="#podring" x="65" y="105" width="170" height="170" />
          <use href="#podring" x="415" y="105" width="170" height="170" />
          <use href="#podring" x="765" y="105" width="170" height="170" />
          <g><rect x="255" y="136" width="140" height="30" rx="15" fill="#fff" stroke="#E5E7EB" /><text className="xp-lbl" x="325" y="156" textAnchor="middle">Shared knowledge</text></g>
          <g><rect x="255" y="214" width="140" height="30" rx="15" fill="#fff" stroke="#E5E7EB" /><text className="xp-lbl" x="325" y="234" textAnchor="middle">Peer feedback</text></g>
          <g><rect x="605" y="136" width="140" height="30" rx="15" fill="#fff" stroke="#E5E7EB" /><text className="xp-lbl" x="675" y="156" textAnchor="middle">Mentorship</text></g>
          <g><rect x="583" y="214" width="184" height="30" rx="15" fill="#fff" stroke="#E5E7EB" /><text className="xp-lbl" x="675" y="234" textAnchor="middle">Complementary expertise</text></g>
          <g><rect x="382" y="26" width="236" height="32" rx="16" fill="#FFF6E0" stroke="#FFB020" /><text className="xp-lbl" x="500" y="47" textAnchor="middle">Joint project opportunities</text></g>
          <text className="xp-pod" x="150" y="300" textAnchor="middle">Your pod</text>
          <text className="xp-pod" x="500" y="300" textAnchor="middle">Another pod</text>
          <text className="xp-pod" x="850" y="300" textAnchor="middle">Another pod</text>
        </svg>

        <svg className="xp xp-tall" viewBox="0 0 340 540" role="img" aria-label="Three pods connected by shared knowledge and mentorship">
          <g stroke="#B3B8F4" strokeWidth="2" strokeDasharray="6 6" fill="none"><path d="M170 150V192" /><path d="M170 330V372" /></g>
          <use href="#podring" x="95" y="5" width="150" height="150" />
          <use href="#podring" x="95" y="185" width="150" height="150" />
          <use href="#podring" x="95" y="365" width="150" height="150" />
          <g><rect x="95" y="156" width="150" height="28" rx="14" fill="#fff" stroke="#E5E7EB" /><text className="xp-lbl" x="170" y="175" textAnchor="middle">Shared knowledge</text></g>
          <g><rect x="95" y="336" width="150" height="28" rx="14" fill="#fff" stroke="#E5E7EB" /><text className="xp-lbl" x="170" y="355" textAnchor="middle">Mentorship</text></g>
          <text className="xp-pod" x="60" y="86" textAnchor="middle">Your</text>
          <text className="xp-pod" x="60" y="106" textAnchor="middle">pod</text>
          <text className="xp-pod" x="285" y="266" textAnchor="middle">Another</text>
          <text className="xp-pod" x="285" y="286" textAnchor="middle">pod</text>
          <text className="xp-pod" x="60" y="446" textAnchor="middle">Another</text>
          <text className="xp-pod" x="60" y="466" textAnchor="middle">pod</text>
        </svg>

        <div className="xp-list"><span className="chip">Shared knowledge</span><span className="chip">Peer feedback</span><span className="chip">Mentorship</span><span className="chip">Complementary expertise</span><span className="chip a">Joint project opportunities</span></div>

        <div className="xp-text">
          <p className="p">Each Pod works on its own today. In future, we want Pods to be able to support one another through shared knowledge, peer feedback, mentorship, complementary expertise and joint project opportunities.</p>
          <p className="p" style={{ color: '#10152D', fontWeight: '500' }}>Your pod would keep its own focus while connecting with others when collaboration creates value.</p>
        </div>
        <div className="xp-foot">
          <p className="say">Independent teams. Shared opportunities. Greater possibilities.</p>
          <a className="btn btn-primary" href="#how">See How Pods Work Today <Icon name="arrow" /></a>
        </div>
      </div>
    </section>
  );
}
