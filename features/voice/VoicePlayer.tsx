'use client';

import { useEffect, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { ownRequest } from '@/lib/own-site';
import { clock, spokenDuration } from '@/lib/voice';
import accountStyles from '../account/settings.module.css';
import styles from './voice.module.css';

/** One voice note plays at a time on a page. */
let playing: HTMLAudioElement | null = null;

const PROBLEM: Record<number, string> = {
  401: 'Your session has ended. Sign in again to listen.',
  404: 'This voice note is not available.',
  429: 'Too many tries in a short time. Wait a minute, then try again.',
};

/**
 * Plays a voice note: play, pause, replay, seek. The sound is fetched from Ceempod only when someone presses play, as
 * the signed-in member, and kept in this page's memory only.
 */
export function VoicePlayer({ noteId, blob, durationMs, waveform, name }: {
  /** A sent note, or `blob`: one just recorded. */
  noteId?: string;
  blob?: Blob;
  durationMs: number;
  waveform: readonly number[];
  /** "Voice note from Kojo": the start of every control's name. */
  name: string;
}) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const url = useRef('');
  const wanted = useRef(0);
  const [state, setState] = useState<'idle' | 'loading' | 'playing' | 'paused' | 'ended'>('idle');
  const [at, setAt] = useState(0);
  const [problem, setProblem] = useState('');
  const total = durationMs / 1000;

  useEffect(
    () => () => {
      audio.current?.pause();
      if (playing === audio.current) playing = null;
      audio.current = null;
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = '';
    },
    [],
  );

  async function load(): Promise<HTMLAudioElement> {
    if (audio.current) return audio.current;
    let data = blob;
    if (!data) {
      const res = await ownRequest(`/api/voice/${noteId}`);
      if (!res.ok) throw new Error(PROBLEM[res.status] ?? 'This voice note could not be loaded. Try again.');
      data = await res.blob();
    }
    url.current = URL.createObjectURL(data);
    const el = new Audio(url.current);
    el.preload = 'auto';
    await new Promise<void>((ready, fail) => {
      el.onloadedmetadata = () => ready();
      el.onerror = () => fail(new Error('This browser can’t play this voice note.'));
    });
    if (!Number.isFinite(el.duration)) {
      // Recordings are saved without their length; until it is known, the browser cannot seek. Asking for the end finds it.
      await new Promise<void>((ready) => {
        const done = () => { el.ontimeupdate = null; ready(); };
        el.ontimeupdate = done;
        setTimeout(done, 1500);
        el.currentTime = 1e7;
      });
      el.currentTime = 0;
    }
    el.onerror = null;
    el.ontimeupdate = () => setAt(Math.min(el.currentTime, total));
    el.onplay = () => setState('playing');
    el.onpause = () => setState((s) => (s === 'ended' ? s : 'paused'));
    el.onended = () => { setState('ended'); setAt(total); wanted.current = 0; };
    audio.current = el;
    return el;
  }

  async function toggle() {
    if (state === 'loading') return;
    if (state === 'playing') return audio.current?.pause();
    setProblem('');
    if (!audio.current) setState('loading');
    try {
      const el = await load();
      if (playing && playing !== el) playing.pause();
      playing = el;
      if (state === 'ended') el.currentTime = wanted.current;
      else if (wanted.current) el.currentTime = wanted.current;
      wanted.current = 0;
      await el.play();
    } catch (e) {
      setState('idle');
      if (url.current && !audio.current) { URL.revokeObjectURL(url.current); url.current = ''; }
      setProblem(e instanceof TypeError || !(e instanceof Error) || e.name !== 'Error'
        ? 'This voice note could not be loaded. Check your connection and try again.' : e.message);
    }
  }

  function seek(to: number) {
    setAt(to);
    wanted.current = to;
    if (audio.current) audio.current.currentTime = to;
    if (state === 'ended') setState('paused');
  }

  const label = state === 'playing' ? 'Pause' : state === 'loading' ? 'Loading' : state === 'ended' ? 'Replay' : 'Play';
  return (
    <div className={styles.voice} data-voice={state}>
      <div className={styles.player} role="group" aria-label={`${name}, ${spokenDuration(durationMs)}`}>
        <button type="button" className={styles.round} onClick={() => void toggle()} aria-label={`${label}: ${name}`}
          aria-busy={state === 'loading' || undefined}>
          <AppIcon name={state === 'playing' ? 'pause' : state === 'ended' ? 'history' : 'play'} />
        </button>
        <div className={styles.track}>
          <div className={styles.bars} aria-hidden="true">
            {waveform.map((h, i) => (
              <span key={i} style={{ height: `${Math.max(8, h)}%` }} data-played={at > 0 && i / waveform.length < at / total ? '' : undefined} />
            ))}
          </div>
          <input type="range" min={0} max={total} step={0.1} value={Math.min(at, total)} aria-label={`Position: ${name}`}
            aria-valuetext={`${spokenDuration(at * 1000)} of ${spokenDuration(durationMs)}`} onChange={(e) => seek(Number(e.target.value))} />
        </div>
        <span className={styles.time}>{clock(state === 'idle' && at === 0 ? durationMs : at * 1000)}</span>
      </div>
      {problem && (
        <p className={accountStyles.formError} role="alert">
          <AppIcon name="alert" size={18} />
          <span>{problem}</span>
        </p>
      )}
    </div>
  );
}
