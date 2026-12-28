'use client';

import { useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button } from '@/components/ui/Button';
import type { Media } from '@/lib/calls';
import accountStyles from '../account/settings.module.css';
import { useCalls } from './CallCentre';
import type { Start } from './api';
import styles from './calls.module.css';

function Problem({ text }: { text: string }) {
  if (!text) return null;
  return (
    <p className={accountStyles.formError} role="alert" data-call-problem>
      <AppIcon name="alert" size={18} />
      <span>{text}</span>
    </p>
  );
}

/** "Audio call" and "Video call" in a direct conversation; "Start a meeting now" in a Pod. */
export function StartButtons({ conversationId, podId }: { conversationId?: string; podId?: string }) {
  const calls = useCalls();
  const [problem, setProblem] = useState('');
  if (!calls) return null;
  const go = async (media: Media) => {
    setProblem('');
    const what: Start | null = podId ? { pod: podId, media } : conversationId ? { conversation: conversationId, media } : null;
    if (what) setProblem(await calls.start(what));
  };
  return (
    <div className={accountStyles.fieldset} data-start-call>
      <div className={styles.actions}>
        <Button variant={podId ? 'primary' : 'secondary'} onClick={() => void go('video')} disabled={calls.busy}>
          <AppIcon name="video" /> {podId ? 'Start a video meeting' : 'Video call'}
        </Button>
        <Button variant="secondary" onClick={() => void go('audio')} disabled={calls.busy}>
          <AppIcon name="phone" /> {podId ? 'Start an audio meeting' : 'Audio call'}
        </Button>
      </div>
      <Problem text={problem} />
    </div>
  );
}

export function JoinButton({ meetingId, media, label = 'Join' }: { meetingId: string; media: Media; label?: string }) {
  const calls = useCalls();
  const [problem, setProblem] = useState('');
  if (!calls) return null;
  if (calls.activeId === meetingId) return <p className={accountStyles.muted}>You are in this now.</p>;
  return (
    <div className={accountStyles.fieldset}>
      <div className={styles.actions}>
        <Button onClick={async () => setProblem(await calls.join(meetingId, media))} disabled={calls.busy}>
          <AppIcon name={media === 'video' ? 'video' : 'phone'} /> {label}
        </Button>
      </div>
      <Problem text={problem} />
    </div>
  );
}
