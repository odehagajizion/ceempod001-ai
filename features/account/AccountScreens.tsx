import Link from 'next/link';
import type { ReactNode } from 'react';
import { PolicyPlaceholder } from '@/components/patterns/PolicyPlaceholder';
import { AppIcon, type AppIconName } from '@/components/ui/AppIcon';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/Display';
import { Tabs } from '@/components/ui/Tabs';
import {
  CONVERSATION_KINDS,
  type AccessLogEntry,
  type Conversation,
  type Notice,
  type Notification,
} from '@/lib/communication';
import type { Loaded } from '@/lib/pods';
import { fmtDate } from '../projects/ProjectParts';
import styles from './settings.module.css';

function StatusNotice({ result, children }: { result: Loaded<unknown>; children: ReactNode }) {
  if (result.kind === 'ready') return null;
  return (
    <p className={styles.notice} data-backend-notice>
      <AppIcon name="info" size={18} />
      <span>
        {result.kind === 'signed-out'
          ? children
          : 'This is not connected yet, so nothing can be shown.'}
      </span>
    </p>
  );
}

/* ---------------------------------------------------------------- settings hub */

const SETTINGS: { href: string; title: string; body: string; icon: AppIconName }[] = [
  {
    href: '/profile',
    title: 'Profile',
    body: 'Your name, headline, areas and links.',
    icon: 'user',
  },
  {
    href: '/settings/privacy',
    title: 'Privacy',
    body: 'Who can see each part of your profile.',
    icon: 'lock',
  },
  {
    href: '/settings/notifications',
    title: 'Notifications',
    body: 'What Ceempod tells you about.',
    icon: 'bell',
  },
  {
    href: '/settings/access-log',
    title: 'Access log',
    body: 'Who viewed or changed information about you, and why.',
    icon: 'list',
  },
  {
    href: '/notices',
    title: 'Notices',
    body: 'Decisions that concern you, with ways to appeal.',
    icon: 'shield',
  },
  {
    href: '/help',
    title: 'Help and support',
    body: 'How Ceempod works and how to get help.',
    icon: 'info',
  },
];

export function SettingsHub() {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Settings</h1>
        <p className={styles.lead}>Your profile, privacy and notifications, all in one place.</p>
        <p className={styles.notice} data-backend-notice>
          <AppIcon name="info" size={18} />
          <span>
            Accounts are not open yet. Settings you change are kept in this browser tab only.
          </span>
        </p>
      </header>
      <ul className={styles.hub}>
        {SETTINGS.map((s) => (
          <li key={s.href}>
            <Link href={s.href} className={styles.hubLink}>
              <AppIcon name={s.icon} size={22} />
              <span>
                <span className={styles.rowTitle}>{s.title}</span>
                <span className={styles.muted}>{s.body}</span>
              </span>
              <AppIcon name="chevronRight" size={18} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------------------------------------------------------- access log */

export function AccessLogScreen({ result }: { result: Loaded<AccessLogEntry[]> }) {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Access log</h1>
        <p className={styles.lead}>See who viewed or changed information about you, and why.</p>
        <StatusNotice result={result}>
          Accounts are not open yet, so there is no access to show. Nothing on this page is sample
          data.
        </StatusNotice>
      </header>
      {result.kind === 'ready' &&
        (result.data.length === 0 ? (
          <EmptyState icon="list" title="No access recorded">
            <p>Changes you make and access by others will appear here.</p>
          </EmptyState>
        ) : (
          <ol className={styles.log}>
            {result.data.map((e) => (
              <li key={e.id} className={styles.logRow}>
                <p className={styles.rowTitle}>
                  {e.actor} {e.action}
                </p>
                <p className={styles.muted}>Reason: {e.reason}</p>
                <time className={styles.muted} dateTime={e.at}>
                  {fmtDate(e.at)}
                </time>
              </li>
            ))}
          </ol>
        ))}
      <section className={styles.panel} aria-labelledby="log-what">
        <h2 id="log-what" className={styles.panelTitle}>
          What appears here
        </h2>
        <ul className={styles.bullets}>
          <li>Each change you make to who can see your profile.</li>
          <li>
            Each time someone else views or changes information about you, with the reason they
            gave.
          </li>
        </ul>
        <p className={styles.muted}>You see your own log only.</p>
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- notices */

export function NoticesScreen({ result }: { result: Loaded<Notice[]> }) {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Notices</h1>
        <p className={styles.lead}>
          Decisions and actions that concern you, such as removal notices or appeal outcomes, with
          how to appeal.
        </p>
        <StatusNotice result={result}>
          Accounts are not open yet, so there are no notices. Nothing on this page is sample data.
        </StatusNotice>
      </header>
      {result.kind === 'ready' &&
        (result.data.length === 0 ? (
          <EmptyState icon="shield" title="No notices">
            <p>
              Nothing has been decided about you. If something is, you will see it here, always.
            </p>
          </EmptyState>
        ) : (
          <ul className={styles.log}>
            {result.data.map((n) => (
              <li key={n.id} className={styles.logRow}>
                <p className={styles.rowTitle}>{n.title}</p>
                <p>{n.body}</p>
                <time className={styles.muted} dateTime={n.at}>
                  {fmtDate(n.at)}
                </time>
                {n.appealHref && (
                  <ButtonLink href={n.appealHref} variant="secondary">
                    Appeal this decision
                  </ButtonLink>
                )}
              </li>
            ))}
          </ul>
        ))}
      <p className={styles.muted}>
        Notices about you are always delivered and cannot be turned off.
      </p>
    </div>
  );
}

/* ---------------------------------------------------------------- inbox */

export function InboxScreen({
  conversations,
  notifications,
}: {
  conversations: Loaded<Conversation[]>;
  notifications: Loaded<Notification[]>;
}) {
  const convo = (
    <div className={styles.stack}>
      {conversations.kind === 'ready' && conversations.data.length > 0 ? (
        <ul className={styles.log}>
          {conversations.data.map((c) => (
            <li key={c.id} className={styles.logRow}>
              <p className={styles.rowTitle}>{c.title}</p>
              <p className={styles.muted}>
                {c.unread > 0 ? `${c.unread} unread · ` : ''}
                <time dateTime={c.lastAt}>{fmtDate(c.lastAt)}</time>
              </p>
            </li>
          ))}
        </ul>
      ) : (
        <ul className={styles.kinds}>
          {CONVERSATION_KINDS.map((k) => (
            <li key={k.id} className={styles.kind}>
              <p className={styles.rowTitle}>{k.label}</p>
              <p className={styles.muted}>{k.body}</p>
              <p className={styles.muted}>
                {conversations.kind === 'ready' ? 'No conversations yet.' : 'Not connected yet.'}
              </p>
            </li>
          ))}
        </ul>
      )}
      <section className={styles.panel} aria-labelledby="safety-title">
        <h3 id="safety-title" className={styles.panelTitle}>
          <AppIcon name="shield" size={18} /> Safe messaging
        </h3>
        <ul className={styles.bullets}>
          <li>Messaging is not open yet, so there is nowhere to write a message.</li>
          <li>When it opens, every message can be reported.</li>
          <li>There is no general admin view of members’ messages.</li>
        </ul>
        <PolicyPlaceholder
          kind="unresolved"
          topic="How blocking works"
          reference="Phase 2B readiness plan, GAP-04"
        >
          <p>
            Whether blocking covers direct messages only or Pod conversations too has not been
            decided.
          </p>
        </PolicyPlaceholder>
        <PolicyPlaceholder
          kind="unresolved"
          topic="Editing and deleting messages"
          reference="Phase 2B readiness plan, GAP-20"
        />
        <PolicyPlaceholder
          kind="operations"
          topic="Who answers support conversations"
          reference="Phase 2B readiness plan, GAP-15"
        />
      </section>
    </div>
  );
  const notes = (
    <div className={styles.stack}>
      {notifications.kind === 'ready' ? (
        notifications.data.length === 0 ? (
          <EmptyState icon="bell" title="You are all caught up" headingLevel={3}>
            <p>New notifications appear here.</p>
          </EmptyState>
        ) : (
          <ul className={styles.log}>
            {notifications.data.map((n) => (
              <li key={n.id} className={styles.logRow} data-unread={!n.read || undefined}>
                <p className={styles.rowTitle}>
                  {n.href ? <Link href={n.href}>{n.text}</Link> : n.text}
                </p>
                <time className={styles.muted} dateTime={n.at}>
                  {fmtDate(n.at)}
                </time>
              </li>
            ))}
          </ul>
        )
      ) : (
        <EmptyState
          icon="bell"
          title="Notifications are not connected yet"
          headingLevel={3}
          action={
            <ButtonLink href="/settings/notifications" variant="secondary">
              Notification settings
            </ButtonLink>
          }
        >
          <p>
            Updates about your Pods, tasks, reviews and applications will appear here. Nothing is
            shown in their place.
          </p>
        </EmptyState>
      )}
    </div>
  );
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Inbox</h1>
        <p className={styles.lead}>
          Conversations with your Pod and the people you work with, and updates about your work.
        </p>
        <StatusNotice result={conversations}>
          Accounts are not open yet, so there are no conversations or notifications. Nothing on this
          page is sample data.
        </StatusNotice>
      </header>
      <Tabs
        label="Inbox"
        items={[
          { id: 'conversations', label: 'Conversations', content: convo },
          { id: 'notifications', label: 'Notifications', content: notes },
        ]}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- help */

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: 'What is Ceempod?',
    a: 'A place to learn and build together. You join a small team, called a Pod, and work on a real project with feedback on your work.',
  },
  {
    q: 'Do I need to be a student?',
    a: 'No. Ceempod is for anyone who wants to learn by building: people studying, working, changing careers or building their own project.',
  },
  {
    q: 'What do “Learner” and “Builder” mean?',
    a: 'They describe how you take part. Everyone has the same account and the same Ceempod, and you can change your description at any time.',
  },
  {
    q: 'Who can see my profile?',
    a: (
      <>
        Only you, until you choose to share a part of it. You choose who sees each part in{' '}
        <Link href="/settings/privacy">Privacy settings</Link>, and every change asks you to
        confirm.
      </>
    ),
  },
  {
    q: 'What is the Guild?',
    a: 'The Guild reviews venture applications and writes feedback for applicants. Guild roles are separate from member accounts.',
  },
  {
    q: 'Why does the app say things are “not connected yet”?',
    a: 'Ceempod is in preview. The screens work, but accounts and saved data are not switched on yet. Nothing you enter is sent anywhere, and no example data is shown in place of real data.',
  },
];

export function HelpScreen() {
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>Help and support</h1>
        <p className={styles.lead}>How Ceempod works, and where to go next.</p>
      </header>
      <section className={styles.block} aria-labelledby="faq-title">
        <h2 id="faq-title" className={styles.blockTitle}>
          Common questions
        </h2>
        <div className={styles.faq}>
          {FAQ.map((f) => (
            <details key={f.q} className={styles.faqItem}>
              <summary>{f.q}</summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </section>
      <section className={styles.block} aria-labelledby="support-title">
        <h2 id="support-title" className={styles.blockTitle}>
          Contact support
        </h2>
        <p className={styles.notice} data-backend-notice>
          <AppIcon name="info" size={18} />
          <span>Support conversations are not available yet.</span>
        </p>
        <PolicyPlaceholder
          kind="operations"
          topic="Who answers support conversations"
          reference="Phase 2B readiness plan, GAP-15"
        >
          <p>How support is staffed has not been decided, so there is no support form here.</p>
        </PolicyPlaceholder>
      </section>
      <section className={styles.block} aria-labelledby="where-title">
        <h2 id="where-title" className={styles.blockTitle}>
          Where to go
        </h2>
        <ul className={styles.hub}>
          {[
            { href: '/onboarding', title: 'Set up your profile', icon: 'list' as const },
            { href: '/discover', title: 'Find a Pod', icon: 'discover' as const },
            { href: '/settings', title: 'Settings', icon: 'user' as const },
          ].map((l) => (
            <li key={l.href}>
              <Link href={l.href} className={styles.hubLink}>
                <AppIcon name={l.icon} size={22} />
                <span className={styles.rowTitle}>{l.title}</span>
                <AppIcon name="chevronRight" size={18} />
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
