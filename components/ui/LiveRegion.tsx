'use client';

import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

type Politeness = 'polite' | 'assertive';
type Announce = (message: string, politeness?: Politeness) => void;

const AnnounceContext = createContext<Announce | null>(null);

/**
 * Screen-reader announcements for status changes (handoff §8.9 "live regions for status changes").
 * Mount once near the root of an area; call useAnnounce()(message) after an action completes.
 * The regions exist in the DOM from the start, which screen readers need to pick up later changes.
 */
export function LiveRegionProvider({ children }: { children: ReactNode }) {
  const [polite, setPolite] = useState('');
  const [assertive, setAssertive] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const announce = useCallback<Announce>((message, politeness = 'polite') => {
    const set = politeness === 'assertive' ? setAssertive : setPolite;
    // Clear first so repeating the same message is announced again.
    set('');
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => set(message), 50);
  }, []);

  return (
    <AnnounceContext.Provider value={announce}>
      {children}
      <div className="cp-visually-hidden" role="status" aria-live="polite" aria-atomic="true">{polite}</div>
      <div className="cp-visually-hidden" role="alert" aria-live="assertive" aria-atomic="true">{assertive}</div>
    </AnnounceContext.Provider>
  );
}

export function useAnnounce(): Announce {
  const ctx = useContext(AnnounceContext);
  if (!ctx) throw new Error('useAnnounce must be used inside <LiveRegionProvider>');
  return ctx;
}
