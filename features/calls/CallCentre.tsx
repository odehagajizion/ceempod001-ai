'use client';

import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { isOpen, type CallNotice, type Media, type Meeting } from '@/lib/calls';
import { mediaProblem } from '@/lib/media-problem';
import { beat, endCall, joinCall, leaveCall, respond, startCall, updates, type Start } from './api';
import { CallPanel } from './CallPanel';
import type { MediaSession, MediaState } from './media/session';
import { startRinging } from './ring';
import styles from './calls.module.css';

/**
 * Calls, everywhere in the signed-in app: hears about incoming calls, holds the one call this tab is in, and keeps it
 * going while the member moves between pages. Rendered only when calls are configured.
 */
const POLL_MS = 5_000;
const POLL_HIDDEN_MS = 15_000;
const BEAT_MS = 15_000;
const BEAT_RINGING_MS = 3_000;

export interface Active {
  meeting: Meeting;
  media: MediaState | null;
  /** When `meeting` was received, for the running time. */
  heardAt: number;
  problem: string;
  severalCameras: boolean;
}
interface Calls {
  busy: boolean;
  /** The call this tab is in. */
  activeId: string;
  start: (what: Start) => Promise<string>;
  join: (meetingId: string, media: Media) => Promise<string>;
}
const CallsContext = createContext<Calls | null>(null);
/** Null when calls are not configured: show nothing about them. */
export const useCalls = () => useContext(CallsContext);

const overWords = (m: Meeting) =>
  m.kind === 'pod' ? 'The meeting has ended.'
  : m.status === 'declined' ? `${m.title} declined the call.`
  : m.status === 'missed' ? `${m.title} did not answer.` : 'The call has ended.';

const DISMISSED = 'ceempod-call-notices';
const readDismissed = (): string[] => {
  try { return JSON.parse(sessionStorage.getItem(DISMISSED) ?? '[]') as string[]; } catch { return []; }
};

export function CallCentre({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const app = useRef<HTMLDivElement>(null);
  const session = useRef<MediaSession | null>(null);
  const call = useRef<Meeting | null>(null);
  const joining = useRef(false);
  const [active, setActive] = useState<Active | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(true);
  const [notices, setNotices] = useState<CallNotice[]>([]);
  const [dismissed, setDismissed] = useState<string[]>([]);
  /** The last thing that happened, after a call: "Kojo did not answer." */
  const [after, setAfter] = useState<{ text: string; again: { id: string; media: Media } | null } | null>(null);

  const patch = useCallback((change: Partial<Active>) => setActive((a) => (a ? { ...a, ...change } : a)), []);

  /** Leaves the media room and forgets the call. `tell`: also hang up in the database. */
  const finish = useCallback((text: string, { tell, again = false }: { tell: boolean; again?: boolean }) => {
    const m = call.current;
    const s = session.current;
    if (!m) return;
    const media: Media = s?.state().me.cameraOn ? 'video' : 'audio';
    call.current = null;
    session.current = null;
    void s?.leave();
    if (tell) void leaveCall(m.meetingId).then(() => router.refresh());
    else router.refresh();
    setActive(null);
    setAfter(text ? { text, again: again ? { id: m.meetingId, media } : null } : null);
  }, [router]);

  const enter = useCallback(async (meetingId: string, media: Media): Promise<string> => {
    const joined = await joinCall(meetingId);
    if (!joined.ok) return joined.message;
    const { meeting, url, token } = joined.data;
    const { startLivekit } = await import('./media/livekit').catch(() => ({ startLivekit: null }));
    if (!startLivekit) {
      void leaveCall(meetingId);
      return 'The call could not start. Check your connection and try again.';
    }
    const s: MediaSession = startLivekit(() => {
      if (session.current !== s) return;
      const state = s.state();
      patch({ media: state });
      if (state.connection !== 'ended') return;
      if (state.ended === 'elsewhere') finish('You joined this call on another device or tab.', { tell: false });
      else if (state.ended === 'removed')
        // Closed by the other side, or no longer allowed here: ask Ceempod which.
        void beat(meetingId).then((b) => {
          if (session.current !== s) return;
          if (b.ok && isOpen(b.data.status)) finish('You were disconnected from the call.', { tell: true, again: true });
          else finish(b.ok ? overWords(b.data) : 'You are no longer in this call.', { tell: false });
        });
      else finish('The connection was lost.', { tell: false, again: true });
    });
    session.current = s;
    call.current = meeting;
    setAfter(null);
    setOpen(true);
    setActive({ meeting, media: s.state(), heardAt: Date.now(), problem: '', severalCameras: false });
    try {
      await s.connect(url, token);
    } catch {
      if (session.current === s) finish('The call could not connect. A firewall or a weak connection can cause this.', { tell: true, again: true });
      return '';
    }
    // Someone whose microphone or camera is blocked still joins: they can hear, and see why.
    const problems: string[] = [];
    await s.setMicrophone(true).catch((e: unknown) => problems.push(mediaProblem(e, 'microphone')));
    if (media === 'video') await s.setCamera(true).catch((e: unknown) => problems.push(mediaProblem(e, 'camera')));
    if (session.current !== s) { void s.leave(); return ''; } // it ended while the browser was asking
    patch({ media: s.state(), problem: problems.join(' '), severalCameras: await s.hasSeveralCameras().catch(() => false) });
    return '';
  }, [finish, patch]);

  /** One at a time: a second press, or a call while in one, does nothing new. */
  const once = useCallback(async (work: () => Promise<string>): Promise<string> => {
    if (joining.current) return '';
    joining.current = true;
    setBusy(true);
    try { return await work(); } finally { joining.current = false; setBusy(false); }
  }, []);

  const join = useCallback((id: string, media: Media) => once(async () => {
    if (call.current?.meetingId === id) { setOpen(true); return ''; }
    if (call.current) finish('', { tell: true });
    return enter(id, media);
  }), [enter, finish, once]);
  const start = useCallback((what: Start) => once(async () => {
    if (call.current) return 'You are already in a call. Leave it first.';
    const started = await startCall(what);
    return started.ok ? enter(started.data, what.media) : started.message;
  }), [enter, once]);

  /* "I am still here": keeps this member present, and hears when the call is over or they may no longer be in it. */
  const activeId = active?.meeting.meetingId ?? '';
  const ringing = active?.meeting.status === 'ringing';
  useEffect(() => {
    if (!activeId) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const b = await beat(activeId);
      if (stopped || call.current?.meetingId !== activeId) return;
      if (b.ok && !isOpen(b.data.status)) return finish(overWords(b.data), { tell: false });
      if (!b.ok && (b.status === 401 || b.status === 403 || b.status === 404))
        return finish(b.status === 401 ? 'Your session has ended, so you left the call. Sign in again.' : 'You are no longer in this call.', { tell: false });
      if (b.ok) {
        call.current = b.data;
        patch({ meeting: b.data, heardAt: Date.now() });
      }
      timer = setTimeout(() => void tick(), ringing ? BEAT_RINGING_MS : BEAT_MS);
    };
    timer = setTimeout(() => void tick(), ringing ? BEAT_RINGING_MS : 1_000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [activeId, ringing, finish, patch]);

  /* News: polled, because the app has no live connection to the database. Slower when the tab is hidden. */
  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      clearTimeout(timer);
      const u = await updates();
      if (stopped) return;
      if (u.ok) setNotices((old) => (JSON.stringify(old) === JSON.stringify(u.data) ? old : u.data));
      else if (u.status === 401) setNotices([]);
      timer = setTimeout(() => void tick(), document.hidden ? POLL_HIDDEN_MS : POLL_MS);
    };
    const wake = () => { if (!document.hidden) void tick(); };
    // Read here and not while rendering: the server has no session storage.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDismissed(readDismissed());
    void tick();
    document.addEventListener('visibilitychange', wake);
    return () => { stopped = true; clearTimeout(timer); document.removeEventListener('visibilitychange', wake); };
  }, []);

  /* Leaving the signed-in app (signing out, for example) hangs up. */
  useEffect(() => () => {
    if (call.current) void leaveCall(call.current.meetingId);
    void session.current?.leave();
    call.current = null;
    session.current = null;
  }, []);

  /* The full-size call covers the page, so the page behind it is out of reach for keyboards and screen readers. */
  const covering = !!active && open;
  useEffect(() => { if (app.current) app.current.inert = covering; }, [covering]);

  /* Keep the screen on during a call, where the browser can. */
  useEffect(() => {
    if (!activeId || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    const hold = () => {
      if (document.hidden) return;
      navigator.wakeLock.request('screen').then((l) => { if (done) void l.release(); else lock = l; }, () => {});
    };
    hold();
    document.addEventListener('visibilitychange', hold);
    return () => { done = true; document.removeEventListener('visibilitychange', hold); void lock?.release(); };
  }, [activeId]);

  const shown = notices.filter((n) => n.meetingId !== activeId && n.meetingId !== after?.again?.id && !dismissed.includes(`${n.meetingId}:${n.why}`));
  const incoming = shown.find((n) => n.why === 'incoming');
  const incomingId = incoming?.meetingId ?? '';
  useEffect(() => (incomingId ? startRinging() : undefined), [incomingId]);

  const hide = (n: CallNotice) => {
    const next = [...dismissed, `${n.meetingId}:${n.why}`].slice(-50);
    setDismissed(next);
    try { sessionStorage.setItem(DISMISSED, JSON.stringify(next)); } catch { /* private browsing: hidden until reload */ }
  };
  const decline = (n: CallNotice) => {
    setNotices((all) => all.filter((x) => x.meetingId !== n.meetingId));
    void respond(n.meetingId, false).then(() => router.refresh());
  };
  const answer = async (n: { meetingId: string }, media: Media) => {
    const problem = await join(n.meetingId, media);
    setNotices((all) => all.filter((x) => x.meetingId !== n.meetingId));
    if (problem) setAfter({ text: problem, again: null });
  };
  const device = async (work: Promise<void> | undefined, name: 'microphone' | 'camera') => {
    try { await work; patch({ problem: '' }); } catch (e) { patch({ problem: mediaProblem(e, name) }); }
  };

  const value = useMemo<Calls>(() => ({ busy, activeId, start, join }), [busy, activeId, start, join]);
  return (
    <CallsContext.Provider value={value}>
      <div ref={app} className={active && !open ? styles.withBar : undefined}>{children}</div>
      <div className={styles.notices} data-call-notices>
        {incoming && (
          <section className={styles.notice} role="alertdialog" aria-label={`${incoming.title} is calling`} data-incoming>
            <p className={styles.noticeTitle}><AppIcon name={incoming.media === 'video' ? 'video' : 'phone'} /> {incoming.title} is calling</p>
            <p>{incoming.media === 'video' ? 'Video call' : 'Audio call'}{activeId && '. Answering leaves the call you are in.'}</p>
            <div className={styles.noticeRow}>
              {incoming.media === 'video' && <Button onClick={() => void answer(incoming, 'video')} disabled={busy}>Answer with video</Button>}
              <Button variant={incoming.media === 'video' ? 'secondary' : 'primary'} onClick={() => void answer(incoming, 'audio')} disabled={busy}>
                {incoming.media === 'video' ? 'Audio only' : 'Answer'}
              </Button>
              <Button variant="danger" onClick={() => decline(incoming)} disabled={busy}>Decline</Button>
            </div>
          </section>
        )}
        <div role="status">
          {shown.filter((n) => n.why !== 'incoming').map((n) => (
            <section key={n.meetingId + n.why} className={styles.notice} data-notice={n.why}>
              <p className={styles.noticeTitle}>
                <AppIcon name={n.why === 'soon' ? 'calendar' : 'video'} />{' '}
                {n.why === 'active' ? `You are still in: ${n.title}` : n.why === 'soon' ? `Starting about now: ${n.title}` : `Meeting on now: ${n.title}`}
              </p>
              <div className={styles.noticeRow}>
                <Button onClick={() => void answer(n, n.media)} disabled={busy}>{n.why === 'active' ? 'Rejoin here' : 'Join'}</Button>
                {n.why === 'active'
                  ? <Button variant="secondary" onClick={() => { setNotices((all) => all.filter((x) => x !== n)); void leaveCall(n.meetingId); }}>Leave it</Button>
                  : <Button variant="secondary" onClick={() => hide(n)}>Not now</Button>}
              </div>
            </section>
          ))}
          {after && !active && (
            <section className={styles.notice} data-call-over>
              <p className={styles.noticeTitle}>{after.text}</p>
              <div className={styles.noticeRow}>
                {after.again && <Button onClick={() => void answer({ meetingId: after.again!.id }, after.again!.media)} disabled={busy}>Rejoin</Button>}
                <Button variant="secondary" onClick={() => setAfter(null)}>Close</Button>
              </div>
            </section>
          )}
        </div>
      </div>
      {active && (
        <CallPanel
          active={active}
          session={session}
          open={open}
          path={path}
          onOpen={setOpen}
          onMicrophone={(on) => void device(session.current?.setMicrophone(on), 'microphone')}
          onCamera={(on) => void device(session.current?.setCamera(on), 'camera')}
          onSwitch={() => void device(session.current?.switchCamera(), 'camera')}
          onSound={() => void session.current?.startSound()}
          onLeave={() => finish('', { tell: true })}
          onEnd={() => {
            const id = activeId;
            finish('', { tell: false });
            void endCall(id).then((r) => { if (!r.ok) setAfter({ text: r.message, again: null }); router.refresh(); });
          }}
        />
      )}
    </CallsContext.Provider>
  );
}
