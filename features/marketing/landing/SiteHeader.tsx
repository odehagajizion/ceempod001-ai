'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/brand/Logo';
import { Icon } from '@/components/icons/Icon';
import { PRIMARY_NAV } from './content/navigation';

/**
 * Landing-page header. Markup matches legacy/static-landing/index.html lines 45-63.
 * The tablet/mobile menu behaviour reproduces legacy js/nav.js (Phase 0, F-05):
 * toggle, close on link click, close on Escape (focus returns to the button),
 * close on outside click, and reset when the viewport grows to desktop width.
 */
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const close = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) buttonRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(true); };
    const onClick = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest('.nav')) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, [open, close]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onChange = () => { if (desktop.matches) close(); };
    desktop.addEventListener('change', onChange);
    return () => desktop.removeEventListener('change', onChange);
  }, [close]);

  return (
    <header className="nav" id="nav">
      <div className="wrap nav-in">
        <a className="logo" href="#top" aria-label="Ceempod home">
          <Logo tone="light" />
        </a>
        <nav
          className={open ? 'nav-links is-open' : 'nav-links'}
          id="site-nav"
          aria-label="Primary"
          onClick={(e) => { if ((e.target as Element).closest('a')) close(); }}
        >
          {PRIMARY_NAV.map((item) => (
            <a key={item.href + item.label} href={item.href}>{item.label}</a>
          ))}
        </nav>
        <div className="nav-actions">
          <a className="nav-signin" href="https://app.ceempod.com/sign-in">Sign In</a>
          <a className="btn btn-primary btn-sm" href="https://app.ceempod.com/sign-up">Get Started</a>
          <button
            ref={buttonRef}
            className="nav-menu"
            type="button"
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-controls="site-nav"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <Icon name={open ? 'close' : 'menu'} />
          </button>
        </div>
      </div>
    </header>
  );
}
