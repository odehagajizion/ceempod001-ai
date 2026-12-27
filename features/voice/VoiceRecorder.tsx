'use client';

import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import { useAnnounce } from '@/components/ui/LiveRegion';
import { mediaProblem } from '@/lib/media-problem';
import { ownUpload } from '@/lib/own-site';
import { VOICE_MAX_BYTES, VOICE_MAX_MS, VOICE_MIN_MS, clock, spokenDuration, toWaveform } from '@/lib/voice';
import accountStyles from '../account/settings.module.css';
import { VoicePlayer } from './VoicePlayer';
import styles from './voice.module.css';

/** What browsers can record, best first. The server reads the real format from the file itself. */
const FORMATS = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'];
const LIVE_BARS = 40;

interface Clip { blob: Blob; durationMs: number; waveform: number[] }
type Phase =
  | { name: 'idle' }
  | { name: 'asking' }
  | { name: 'recording' }
  | { name: 'ready'; clip: Clip }
  | { name: 'sending'; clip: Clip; done: number }
  | { name: 'failed'; clip: Clip };

/** Record, listen back, then send or discard. Nothing leaves this page until "Send voice note". */
export function VoiceRecorder({ conversationId, title }: { conversationId: string; title: string }) {
  const router = useRouter();
  const announce = useAnnounce();
  const [phase, setPhase] = useState<Phase>({ name: 'idle' });
  const [problem, setProblem] = useState('');
  const [elapsed, setElapsed] = useState(0);
  const [bars, setBars] = useState<number[]>([]);
  const job = useRef<{ stop: (keep: boolean) => void } | null>(null);
  const upload = useRef<XMLHttpRequest | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      job.current?.stop(false);
      upload.current?.abort();
    };
  }, []);

  const record = useCallback(async () => {
    setProblem('');
    if (typeof MediaRecorder === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setProblem('This browser can’t record voice notes. Try an up-to-date browser, over https.');
      return;
    }
    setPhase({ name: 'asking' });
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      if (alive.current) { setPhase({ name: 'idle' }); setProblem(mediaProblem(e, 'microphone')); }
      return;
    }
    if (!alive.current) { stream.getTracks().forEach((t) => t.stop()); return; }

    const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f));
    const recorder = new MediaRecorder(stream, { ...(mimeType ? { mimeType } : {}), audioBitsPerSecond: 48_000 });
    const chunks: Blob[] = [];
    let size = 0;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const wave = new Float32Array(analyser.fftSize);
    const samples: number[] = [];
    let started = 0;
    let keep = true;
    let finished = false;

    const tick = setInterval(() => {
      if (!started) return;
      analyser.getFloatTimeDomainData(wave);
      samples.push(Math.min(1, Math.sqrt(wave.reduce((sum, x) => sum + x * x, 0) / wave.length) * 4));
      const ms = Date.now() - started;
      setElapsed(ms);
      setBars(samples.slice(-LIVE_BARS));
      if (ms >= VOICE_MAX_MS) stop(true);
    }, 100);
    const stop = (wanted: boolean) => {
      if (finished) return;
      finished = true;
      keep = wanted;
      clearInterval(tick);
      if (recorder.state !== 'inactive') recorder.stop();
      else end();
    };
    const end = () => {
      job.current = null;
      stream.getTracks().forEach((t) => t.stop()); // the browser's "in use" light goes out
      void context.close();
      if (!alive.current) return;
      const durationMs = Math.min(started ? Date.now() - started : 0, VOICE_MAX_MS);
      if (!keep) return setPhase({ name: 'idle' });
      if (durationMs < VOICE_MIN_MS || size === 0) {
        setPhase({ name: 'idle' });
        return setProblem('That was too short. Record again and speak for a moment longer.');
      }
      setPhase({ name: 'ready', clip: { blob: new Blob(chunks, { type: recorder.mimeType.split(';')[0] }), durationMs, waveform: toWaveform(samples) } });
      announce(`Recording stopped, ${spokenDuration(durationMs)}. Listen to it, then send or discard it.`);
    };
    recorder.onstart = () => { started = Date.now(); };
    recorder.ondataavailable = (e) => {
      chunks.push(e.data);
      size += e.data.size;
      if (size > VOICE_MAX_BYTES - 200_000) stop(true);
    };
    recorder.onstop = end;
    recorder.onerror = () => stop(true);
    stream.getAudioTracks()[0]!.onended = () => stop(true); // unplugged, or permission taken back
    job.current = { stop };
    setElapsed(0);
    setBars([]);
    recorder.start(1000);
    setPhase({ name: 'recording' });
    announce('Recording.');
  }, [announce]);

  function send(clip: Clip) {
    setProblem('');
    setPhase({ name: 'sending', clip, done: 0 });
    const x = ownUpload(`/api/voice?conversation=${conversationId}&waveform=${clip.waveform.join(',')}`, clip.blob.type);
    upload.current = x;
    let all = false;
    const fail = (message: string) => {
      upload.current = null;
      if (!alive.current) return;
      setPhase({ name: 'failed', clip });
      setProblem(message);
    };
    x.timeout = 120_000;
    x.upload.onprogress = (e) => { if (e.lengthComputable) setPhase({ name: 'sending', clip, done: e.loaded / e.total }); };
    x.upload.onload = () => { all = true; };
    x.onload = () => {
      if (x.status !== 201) {
        let message = 'The voice note could not be sent. Try again shortly.';
        try { message = (JSON.parse(x.responseText) as { error?: string }).error ?? message; } catch { /* not ours: keep the general message */ }
        return fail(message);
      }
      upload.current = null;
      if (!alive.current) return;
      setPhase({ name: 'idle' });
      announce('Voice note sent.');
      router.refresh();
    };
    x.onerror = x.ontimeout = () => fail(all
      ? 'The connection was lost before Ceempod could confirm. Check the conversation before you send it again.'
      : 'The upload was interrupted. Your recording is still here; check your connection and try again.');
    x.send(clip.blob);
  }
  function cancelUpload(clip: Clip) {
    if (upload.current) { upload.current.onerror = null; upload.current.abort(); upload.current = null; }
    setPhase({ name: 'ready', clip });
  }
  const discard = () => { setProblem(''); setPhase({ name: 'idle' }); };

  return (
    <div className={styles.recorder} data-recorder={phase.name}>
      {problem && (
        <p className={accountStyles.formError} role="alert">
          <AppIcon name="alert" size={18} />
          <span>{problem}</span>
        </p>
      )}
      {(phase.name === 'idle' || phase.name === 'asking') && (
        <>
          <Button variant="secondary" onClick={() => void record()} loading={phase.name === 'asking'}>
            <AppIcon name="mic" /> Record a voice note
          </Button>
          <p className={accountStyles.muted}>
            {phase.name === 'asking'
              ? 'Your browser is asking to use the microphone. Choose “Allow”.'
              : 'Up to 5 minutes. You can listen before you send it. People in this conversation can play it; it can’t be deleted after you send it.'}
          </p>
        </>
      )}
      {phase.name === 'recording' && (
        <>
          <div className={styles.live}>
            <span className={styles.dot} aria-hidden="true" />
            <span className={accountStyles.rowTitle}>Recording</span>
            <span className={styles.time} role="timer" data-elapsed>{clock(elapsed)}</span>
            <div className={styles.bars} aria-hidden="true">
              {Array.from({ length: LIVE_BARS }, (_, i) => (
                <span key={i} style={{ height: `${Math.max(6, (bars[bars.length - LIVE_BARS + i] ?? 0) * 100)}%` }} />
              ))}
            </div>
          </div>
          <div className={styles.row}>
            <Button onClick={() => job.current?.stop(true)}><AppIcon name="stop" /> Stop</Button>
            <Button variant="secondary" onClick={() => { job.current?.stop(false); announce('Recording cancelled.'); }}>Cancel</Button>
          </div>
        </>
      )}
      {(phase.name === 'ready' || phase.name === 'failed') && (
        <>
          <VoicePlayer key={phase.clip.durationMs} blob={phase.clip.blob} durationMs={phase.clip.durationMs} waveform={phase.clip.waveform} name="Your recording" />
          <div className={styles.row}>
            <Button onClick={() => send(phase.clip)}>{phase.name === 'failed' ? 'Try again' : 'Send voice note'}</Button>
            <Button variant="secondary" onClick={() => void record()}>Record again</Button>
            <Button variant="ghost" onClick={discard}>Discard</Button>
          </div>
          <p className={accountStyles.muted}>Goes to: {title}</p>
        </>
      )}
      {phase.name === 'sending' && (
        <>
          <p className={accountStyles.rowTitle}>Sending… {Math.round(phase.done * 100)}%</p>
          <progress value={phase.done} max={1} aria-label="Upload" />
          <Button variant="secondary" onClick={() => cancelUpload(phase.clip)}>Cancel sending</Button>
        </>
      )}
    </div>
  );
}
