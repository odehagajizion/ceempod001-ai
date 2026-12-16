'use client';

import { useEffect, useRef, useState } from 'react';

interface TurnstileApi {
  render(
    el: HTMLElement,
    options: { sitekey: string; theme: 'light'; size: 'flexible'; 'error-callback': () => boolean },
  ): string;
  reset(id: string): void;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<void> | null = null;

/** Added by the app's own (nonced) code, so the content security policy needs no script address for it. */
function load(): Promise<void> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      loading = null;
      script.remove();
      reject(new Error('CAPTCHA script'));
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * Cloudflare Turnstile (R1), only when a site key is configured. The widget adds its token to the form as
 * `cf-turnstile-response`; the server passes it to Supabase Auth, which checks it. This component decides nothing.
 * A token works once, so the widget starts again whenever `resetOn` changes (every answer from the server).
 */
export function Turnstile({ siteKey, resetOn }: { siteKey: string | null; resetOn: unknown }) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!siteKey) return;
    let gone = false;
    load().then(
      () => {
        if (gone || !box.current || !window.turnstile) return;
        widget.current = window.turnstile.render(box.current, {
          sitekey: siteKey,
          theme: 'light',
          size: 'flexible',
          'error-callback': () => {
            setFailed(true);
            return true;
          },
        });
      },
      () => setFailed(true),
    );
    return () => {
      gone = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
    };
  }, [siteKey]);

  useEffect(() => {
    if (widget.current) window.turnstile?.reset(widget.current);
  }, [resetOn]);

  if (!siteKey) return null;
  return (
    <div data-captcha>
      <div ref={box} />
      {failed && (
        <p role="alert">
          The security check could not load. Check your connection or content blocker, then reload the page.
        </p>
      )}
    </div>
  );
}
