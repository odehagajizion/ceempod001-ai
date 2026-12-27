'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { AppIcon, type AppIconName } from '@/components/ui/AppIcon';
import { Avatar } from '@/components/ui/Display';
import type { Person } from '@/lib/calls';
import { clock } from '@/lib/voice';
import type { Active } from './CallCentre';
import type { MediaPerson, MediaSession } from './media/session';
import styles from './calls.module.css';

/** The call on screen: everyone's tile and the controls. Smaller, it is a bar at the bottom while the member works. */
export function CallPanel({ active, session, open, path, onOpen, onMicrophone, onCamera, onSwitch, onSound, onLeave, onEnd }: {
  active: Active;
  session: RefObject<MediaSession | null>;
  open: boolean;
  path: string;
  onOpen: (open: boolean) => void;
  onMicrophone: (on: boolean) => void;
  onCamera: (on: boolean) => void;
  onSwitch: () => void;
  onSound: () => void;
  onLeave: () => void;
  onEnd: () => void;
}) {
  const { meeting, media, problem } = active;
  const panel = useRef<HTMLElement>(null);
  const [now, setNow] = useState(active.heardAt);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  // Following a link from another part of the app (or Back) shows the page: the call shrinks to its bar.
  const [seenPath, setSeenPath] = useState(path);
  if (seenPath !== path) { setSeenPath(path); if (open) onOpen(false); }
  useEffect(() => { if (open) panel.current?.focus(); }, [open]);

  const connected = media?.connection === 'connected';
  const status =
    media?.connection === 'reconnecting' ? 'Reconnecting…'
    : !connected ? 'Connecting…'
    : meeting.status === 'ringing' ? 'Ringing…'
    : clock(meeting.elapsedMs + Math.max(0, now - active.heardAt));
  const announced = media?.connection === 'reconnecting' ? 'Reconnecting' : !connected ? 'Connecting' : meeting.status === 'ringing' ? 'Ringing' : 'Connected';
  const micOn = media?.me.micOn ?? false;
  const cameraOn = media?.me.cameraOn ?? false;
  const meNow = meeting.people.find((p) => p.isMe);
  const others = meeting.people.filter((p) => !p.isMe);
  const inRoom = new Map(media?.others.map((o) => [o.id, o]));
  // Someone can be in the room a moment before the next heartbeat brings their name.
  const unnamed = (media?.others ?? []).filter((o) => !others.some((p) => p.participantId === o.id));
  const tiles = others.filter((p) => inRoom.has(p.participantId) || p.present || meeting.kind === 'direct');
  const count = 1 + tiles.length + unnamed.length;

  return (
    <section
      ref={panel}
      tabIndex={-1}
      className={open ? styles.panel : styles.bar}
      {...(open ? { role: 'dialog', 'aria-modal': true } : {})}
      aria-label={`Call: ${meeting.title}`}
      data-call={media?.connection ?? 'connecting'}
      data-call-status={meeting.status}
      onKeyDown={(e) => { if (open && e.key === 'Escape') onOpen(false); }}
    >
      <header className={styles.head}>
        <div className={styles.names}>
          <h2 className={styles.title}>{meeting.title}</h2>
          <p className={styles.status} data-call-time>{status}</p>
          <p className="cp-visually-hidden" role="status">{announced}</p>
        </div>
        <Control icon={open ? 'minimise' : 'video'} label={open ? 'Back to Ceempod' : 'Open the call'} onClick={() => onOpen(!open)} text={open ? undefined : 'Open'} />
      </header>

      {problem && open && <p className={styles.problem} role="alert"><AppIcon name="alert" size={18} /> <span>{problem}</span></p>}
      {connected && media && !media.soundOn && (
        <button type="button" className={styles.sound} onClick={onSound}><AppIcon name="play" /> Turn on sound</button>
      )}

      <ul className={styles.tiles} data-count={Math.min(count, 5)} hidden={!open} aria-label={`${count} in this call`}>
        {tiles.map((p) => (
          <Tile key={p.participantId} name={p.name} live={inRoom.get(p.participantId)} session={session}
            waiting={meeting.status === 'ringing' ? 'Ringing…' : connected ? waitingWord(p) : ''} />
        ))}
        {unnamed.map((o) => <Tile key={o.id} name="Joining…" live={o} session={session} waiting="" />)}
        <Tile name="You" live={media ? { ...media.me, id: media.me.id || meNow?.participantId || '' } : undefined} session={session} waiting="" me />
      </ul>

      <div className={styles.controls}>
        <Control icon={micOn ? 'mic' : 'micOff'} off={!micOn} label={micOn ? 'Mute' : 'Unmute'} text={open ? (micOn ? 'Mute' : 'Unmute') : undefined} onClick={() => onMicrophone(!micOn)} disabled={!connected} />
        {open && (
          <Control icon={cameraOn ? 'video' : 'videoOff'} off={!cameraOn} label={cameraOn ? 'Turn camera off' : 'Turn camera on'} text="Camera" onClick={() => onCamera(!cameraOn)} disabled={!connected} />
        )}
        {open && cameraOn && active.severalCameras && <Control icon="switchCamera" label="Switch camera" text="Switch" onClick={onSwitch} />}
        <Control icon="hangUp" danger label={meeting.kind === 'direct' ? 'Hang up' : 'Leave the meeting'} text={open ? (meeting.kind === 'direct' ? 'Hang up' : 'Leave') : undefined} onClick={onLeave} />
        {open && meeting.kind === 'pod' && meeting.canManage && <Control icon="close" danger label="End for all" text="End for all" onClick={onEnd} />}
      </div>
      {open && <p className={styles.privacy}>Calls are not recorded or transcribed by Ceempod.</p>}
    </section>
  );
}

const waitingWord = (p: Person) => (p.present ? 'Connecting…' : p.attended ? 'Disconnected' : 'Not here yet');

function Tile({ name, live, session, waiting, me = false }: {
  name: string; live: MediaPerson | undefined; session: RefObject<MediaSession | null>; waiting: string; me?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const id = live?.id ?? '';
  const cameraOn = live?.cameraOn ?? false;
  const picture = live?.picture ?? '';
  useEffect(() => {
    if (!cameraOn || !picture || !video.current) return;
    return session.current?.show(id, video.current);
  }, [id, cameraOn, picture, session]);
  const note = !live ? waiting : live.quality === 'lost' ? 'Reconnecting…' : live.quality === 'weak' ? 'Weak connection' : '';
  return (
    <li className={styles.tile} data-speaking={live?.speaking || undefined} data-tile={me ? 'me' : live ? 'here' : 'waiting'} data-camera={cameraOn ? 'on' : 'off'}>
      {cameraOn ? <video ref={video} className={me ? styles.mirror : undefined} autoPlay playsInline muted aria-label={`${me ? 'Your' : `${name}’s`} camera`} /> : <Avatar name={name} size={88} decorative />}
      <p className={styles.tag}>
        {live && !live.micOn && <><AppIcon name="micOff" size={16} /><span className="cp-visually-hidden">Muted: </span></>}
        <span>{name}</span>
        {note && <span> · {note}</span>}
      </p>
    </li>
  );
}

function Control({ icon, label, text, off, danger, ...rest }: { icon: AppIconName; label: string; text?: string; off?: boolean; danger?: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className={`${styles.control} ${off ? styles.off : ''} ${danger ? styles.danger : ''}`} aria-label={label} title={label} {...rest}>
      <AppIcon name={icon} size={22} />
      {text && <span aria-hidden="true">{text}</span>}
    </button>
  );
}
