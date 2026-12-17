import { Logo } from '@/components/brand/Logo';
import { FOOTER_NAV } from './content/navigation';

// Markup matches legacy/static-landing/index.html lines 731-748.
export function SiteFooter() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot-grid">
          <div className="foot-brand">
            <a className="logo" href="#top" aria-label="Ceempod home">
              <Logo tone="dark" />
            </a>
            <p className="tagl">Real-world experience. Built together.</p>
            <p>A professional experience and collaboration ecosystem connecting people, organisations, capabilities and meaningful work.</p>
          </div>
          {FOOTER_NAV.map((group) => (
            <nav key={group.title} aria-label={group.title}>
              <p className="fh">{group.title}</p>
              <ul>
                {group.links.map((link) => (
                  <li key={link.label}><a href={link.href}>{link.label}</a></li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="foot-bar"><b>Experience. Collaborate. Contribute. Build.</b><span>© Ceempod Technologies Limited. All rights reserved.</span></div>
      </div>
    </footer>
  );
}
