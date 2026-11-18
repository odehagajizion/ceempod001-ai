'use client';

import { useMemo, useSyncExternalStore } from 'react';

/**
 * A draft kept in this browser tab only (sessionStorage), read through useSyncExternalStore so the server
 * render (no draft) and hydration always match. Storage is untrusted: every read goes through `parse`.
 * If storage is blocked (private mode, policy), an in-memory copy keeps the screen working for the visit.
 */
export function createSessionDraft<T>(key: string, parse: (raw: string | null) => T | null) {
  const listeners = new Set<() => void>();
  let memory: string | null = null;

  const read = (): string | null => {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return memory;
    }
  };
  const write = (value: string | null) => {
    try {
      if (value === null) window.sessionStorage.removeItem(key);
      else window.sessionStorage.setItem(key, value);
    } catch {
      memory = value;
    }
    listeners.forEach((l) => l());
  };
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  };
  const server = () => null;

  /** Returns [value, save, clear, hasDraft]. `empty` must be a stable constant. */
  return function useDraft(empty: T): [T, (next: T) => void, () => void, boolean] {
    const raw = useSyncExternalStore(subscribe, read, server);
    const value = useMemo(() => parse(raw) ?? empty, [raw, empty]);
    return [value, (next: T) => write(JSON.stringify(next)), () => write(null), raw !== null];
  };
}
