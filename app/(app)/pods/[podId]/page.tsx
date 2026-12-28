import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ButtonLink } from '@/components/ui/Button';
import { EmptyState, ErrorState, StatusChip } from '@/components/ui/Display';
import { DecideRequest, LeaveOrClose, PodSuggestionSettings } from '@/features/pods/PodLive';
import { AddTask, CheckInFormPanel, OverviewPanel, TaskCard } from '@/features/pods/WorkspaceParts';
import { PodMeetingsTab } from '@/features/calls/PodMeetings';
import { callsOn, loadPodMeetings } from '@/lib/calls-data';
import { formatInZone } from '@/lib/onboarding';
import { loadMatchingConsent } from '@/lib/matching-data';
import {
  coverageLine,
  interestName,
  labelName,
  rhythmName,
  skillName,
  weeklyTimeName,
  type PodDetail,
  type SkillCoverage,
} from '@/lib/pod';
import { Reasons } from '@/features/pods/Suggestions';
import { AskForLead, StepDown } from '@/features/pods/LeadParts';
import { roleTitle } from '@/lib/leads';
import { loadSuggestedRequests } from '@/lib/suggestion-data';
import type { Factors } from '@/lib/suggestions';
import { loadPod, loadPodCoverage, type PodResult } from '@/lib/pod-data';
import { requireViewer } from '@/lib/viewer';
import {
  TABS,
  TASK_STATUSES,
  tabOf,
  tasksIn,
  weekLabel,
  type CheckIn,
  type Workspace,
} from '@/lib/workspace';
import { loadOlderCheckIns, loadWorkspace } from '@/lib/workspace-data';
import styles from '@/features/account/settings.module.css';

export const metadata: Metadata = { title: 'Pod' };

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');

/**
 * A Pod's workspace (E2a E-3..E-5; E2b W-1..W-8): Overview, Tasks and Check-ins, for its members only. Anyone else,
 * and any malformed id, gets 404. Tabs are links, so each has its own address and works without scripts.
 */
export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ podId: string }>;
  searchParams: Search;
}) {
  const { podId } = await params;
  const sp = await searchParams;
  const viewer = await requireViewer(`/pods/${podId}`);
  const tabs = TABS.filter((t) => t.value !== 'meetings' || callsOn());
  const asked = tabOf(one(sp.tab));
  const tab = tabs.some((t) => t.value === asked) ? asked : 'overview';
  const [pod, ws, consent, coverage, suggestedRequests, meetings] = await Promise.all([
    loadPod(podId),
    loadWorkspace(podId, one(sp.archived) === '1'),
    loadMatchingConsent(),
    tab === 'overview' ? loadPodCoverage(podId) : Promise.resolve(null),
    tab === 'overview' ? loadSuggestedRequests(podId) : Promise.resolve({}),
    tab === 'meetings' ? loadPodMeetings(podId) : Promise.resolve(null),
  ]);
  if (pod.kind === 'not-found' || ws.kind === 'not-found') notFound();
  if (pod.kind === 'unavailable' || ws.kind === 'unavailable')
    return (
      <div className={styles.page}>
        <h1 className={styles.title}>Pod</h1>
        <ErrorState title="This Pod could not be loaded">
          <p>Nothing is lost. Try again shortly.</p>
        </ErrorState>
      </div>
    );
  const p = pod.data;
  const before = /^\d{4}-\d{2}-\d{2}$/.test(one(sp.before)) ? one(sp.before) : '';
  const older = tab === 'check-ins' && before ? await loadOlderCheckIns(podId, before) : null;
  return (
    <div className={styles.page} data-pod>
      <header className={styles.head}>
        <h1 className={styles.title}>{p.name}</h1>
        <p className={styles.lead}>{p.purpose}</p>
      </header>
      <nav aria-label="Pod workspace" className={styles.saveRow} data-workspace-tabs>
        {tabs.map((t) => (
          <Link
            key={t.value}
            href={`/pods/${podId}?tab=${t.value}`}
            aria-current={t.value === tab ? 'page' : undefined}
            className={styles.tabLink}
          >
            {t.label}
          </Link>
        ))}
      </nav>
      {tab === 'overview' && (
        <OverviewTab
          p={p}
          ws={ws.data}
          timeZone={viewer.timeZone}
          live={consent.kind === 'ready' && consent.data.live}
          coverage={coverage}
          suggestedRequests={suggestedRequests}
        />
      )}
      {tab === 'tasks' && (
        <TasksTab ws={ws.data} mine={one(sp.mine) === '1'} archived={one(sp.archived) === '1'} />
      )}
      {tab === 'check-ins' && (
        <CheckInsTab
          ws={ws.data}
          older={older?.kind === 'ready' ? older.data : null}
          before={before}
        />
      )}
      {meetings &&
        (meetings.kind === 'ready' ? (
          <PodMeetingsTab ws={ws.data} meetings={meetings.data} timeZone={viewer.timeZone} />
        ) : (
          <ErrorState title="Meetings could not be loaded">
            <p>Nothing is lost. Try again shortly.</p>
          </ErrorState>
        ))}
    </div>
  );
}

function OverviewTab({
  p,
  ws,
  timeZone,
  live,
  coverage,
  suggestedRequests,
}: {
  p: PodDetail;
  ws: Workspace;
  timeZone?: string;
  live: boolean;
  coverage: PodResult<SkillCoverage> | null;
  /** E3b: for the Founder, the reasons on requests that came from a suggestion (by request id). */
  suggestedRequests: Record<string, Factors>;
}) {
  const alone = p.members.length <= 1;
  const myRole = p.members.find((m) => m.isMe)?.role ?? 'member';
  return (
    <>
      <section className={styles.panel} aria-labelledby="overview-title">
        <h2 id="overview-title" className={styles.panelTitle}>
          Overview
        </h2>
        <OverviewPanel ws={ws} />
        <p className={styles.muted}>
          {p.focusSkills.map(skillName).join(', ')} · {weeklyTimeName(p.weeklyTime)} ·{' '}
          {rhythmName(p.rhythm)} ·{' '}
          {p.openSeats > 0
            ? `${p.openSeats} of ${p.seats} seats open`
            : `All ${p.seats} seats taken`}
          {p.interests.length > 0 && ` · Interests: ${p.interests.map(interestName).join(', ')}`}
        </p>
      </section>
      <section className={styles.panel} aria-labelledby="members-title">
        <h2 id="members-title" className={styles.panelTitle}>
          Members
        </h2>
        <ul className={styles.log} data-pod-members>
          {p.members.map((m, i) => (
            <li key={i} className={styles.logRow}>
              <p className={styles.rowTitle}>
                {m.name}
                {m.isMe && ' (you)'}{' '}
                <StatusChip tone="neutral">
                  {roleTitle(m.role, m.label, labelName)}
                </StatusChip>
              </p>
            </li>
          ))}
        </ul>
        <p className={styles.muted}>
          Names show as each member allows in their privacy settings. Pod work and check-ins are
          visible to Pod members only.
        </p>
      </section>
      {p.lead === 'none' && p.status === 'open' && <AskForLead podId={p.podId} asked={p.leadRequested} />}
      <CoveragePanel coverage={coverage} />
      {p.founderIsMe && (
        <section className={styles.panel} aria-labelledby="requests-title">
          <h2 id="requests-title" className={styles.panelTitle}>
            Requests to join
          </h2>
          {p.requests.length === 0 ? (
            <EmptyState icon="check" title="No requests waiting" headingLevel={3}>
              <p>New requests appear here. You decide who joins.</p>
            </EmptyState>
          ) : (
            <ul className={styles.log} data-pod-requests>
              {p.requests.map((r) => (
                <li key={r.requestId} className={styles.logRow}>
                  <p className={styles.rowTitle}>
                    {r.name} <StatusChip tone="info">{labelName(r.label)}</StatusChip>
                  </p>
                  {suggestedRequests[r.requestId] && (
                    <div data-suggested-request>
                      <p className={styles.muted}>
                        <StatusChip tone="info" icon={null}>
                          Suggested by Ceempod
                        </StatusChip>{' '}
                        These reasons come from what this member shares with all members.
                      </p>
                      <Reasons factors={suggestedRequests[r.requestId]!} />
                    </div>
                  )}
                  {r.note && <p>{r.note}</p>}
                  <p className={styles.muted}>Sent {formatInZone(r.requestedAt, timeZone)}</p>
                  <DecideRequest podId={p.podId} requestId={r.requestId} name={r.name} />
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {p.founderIsMe && p.status === 'open' && p.openToSuggestions !== null && (
        <section className={styles.panel} aria-labelledby="suggestions-title">
          <h2 id="suggestions-title" className={styles.panelTitle}>
            Suggestions and interests
          </h2>
          <PodSuggestionSettings
            podId={p.podId}
            open={p.openToSuggestions}
            interests={p.interests}
            live={live}
          />
        </section>
      )}
      <section className={styles.panel} aria-labelledby="leave-title">
        <h2 id="leave-title" className={styles.panelTitle}>
          {myRole === 'founder' ? 'Close the Pod' : myRole === 'interim_lead' ? 'Interim lead' : 'Leave the Pod'}
        </h2>
        {myRole === 'interim_lead' ? (
          <>
            <StepDown podId={p.podId} />
            {alone ? <LeaveOrClose podId={p.podId} kind="close" /> : <LeaveOrClose podId={p.podId} kind="leave" />}
          </>
        ) : p.founderIsMe ? (
          alone ? (
            <LeaveOrClose podId={p.podId} kind="close" />
          ) : (
            <p className={styles.muted}>
              As Founder, you cannot leave or remove anyone while the Pod has members. Handing over
              the Founder role comes later.
            </p>
          )
        ) : (
          <LeaveOrClose podId={p.podId} kind="leave" />
        )}
      </section>
    </>
  );
}

function TasksTab({ ws, mine, archived }: { ws: Workspace; mine: boolean; archived: boolean }) {
  const base = `/pods/${ws.podId}?tab=tasks`;
  const archivedTasks = ws.tasks.filter((t) => t.archived);
  return (
    <section className={styles.panel} aria-labelledby="tasks-title">
      <h2 id="tasks-title" className={styles.panelTitle}>
        Tasks
      </h2>
      <nav aria-label="Show tasks" className={styles.saveRow} data-task-filter>
        <Link href={base} aria-current={!mine ? 'true' : undefined} className={styles.tabLink}>
          All tasks
        </Link>
        <Link
          href={`${base}&mine=1`}
          aria-current={mine ? 'true' : undefined}
          className={styles.tabLink}
        >
          Mine
        </Link>
      </nav>
      <AddTask ws={ws} />
      <p className={styles.muted}>
        Move a task with its “Move to” menu. “In review” means the Pod is checking the work; it is
        not a skill review.
      </p>
      {TASK_STATUSES.map((s) => {
        const list = tasksIn(ws.tasks, s.value, mine);
        return (
          <section key={s.value} aria-labelledby={`col-${s.value}`} data-column={s.value}>
            <h3 id={`col-${s.value}`} className={styles.rowTitle}>
              {s.label}
            </h3>
            {list.length === 0 ? (
              <p className={styles.muted}>No tasks here.</p>
            ) : (
              <ul className={styles.log}>
                {list.map((t) => (
                  <TaskCard key={t.taskId} ws={ws} task={t} />
                ))}
              </ul>
            )}
          </section>
        );
      })}
      {archived ? (
        <section aria-labelledby="col-archived" data-column="archived">
          <h3 id="col-archived" className={styles.rowTitle}>
            Archived
          </h3>
          {archivedTasks.length === 0 ? (
            <p className={styles.muted}>No archived tasks.</p>
          ) : (
            <ul className={styles.log}>
              {archivedTasks.map((t) => (
                <TaskCard key={t.taskId} ws={ws} task={t} />
              ))}
            </ul>
          )}
          <ButtonLink href={base} variant="ghost">
            Hide archived tasks
          </ButtonLink>
        </section>
      ) : (
        <ButtonLink href={`${base}&archived=1`} variant="ghost">
          Show archived tasks
        </ButtonLink>
      )}
    </section>
  );
}

function CheckInList({ items }: { items: CheckIn[] }) {
  const weeks = [...new Set(items.map((c) => c.weekStart))];
  return (
    <>
      {weeks.map((w) => (
        <section key={w} aria-label={`Week of ${weekLabel(w)}`}>
          <h3 className={styles.rowTitle}>{weekLabel(w)}</h3>
          <ul className={styles.log} data-check-ins>
            {items
              .filter((c) => c.weekStart === w)
              .map((c) => (
                <li key={c.checkInId} className={styles.logRow}>
                  <p className={styles.rowTitle}>
                    {c.name}
                    {c.isMe && ' (you)'}
                  </p>
                  <dl className={styles.stack}>
                    {c.moved && (
                      <div>
                        <dt>Moved</dt>
                        <dd>{c.moved}</dd>
                      </div>
                    )}
                    {c.blocked && (
                      <div>
                        <dt>Blocked</dt>
                        <dd>{c.blocked}</dd>
                      </div>
                    )}
                    {c.next && (
                      <div>
                        <dt>Next</dt>
                        <dd>{c.next}</dd>
                      </div>
                    )}
                  </dl>
                </li>
              ))}
          </ul>
        </section>
      ))}
    </>
  );
}

function CheckInsTab({
  ws,
  older,
  before,
}: {
  ws: Workspace;
  older: CheckIn[] | null;
  before: string;
}) {
  const mine = ws.checkIns.find((c) => c.isMe && c.weekStart === ws.thisWeek);
  const shown = older ?? ws.checkIns;
  // The first page covers this week and the 3 before it; each earlier page covers the 8 weeks before the last.
  const earlier = (() => {
    const d = new Date(`${older && before ? before : ws.thisWeek}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - (older && before ? 56 : 21));
    return d.toISOString().slice(0, 10);
  })();
  return (
    <>
      <section className={styles.panel} aria-labelledby="this-week">
        <h2 id="this-week" className={styles.panelTitle}>
          Your check-in for {weekLabel(ws.thisWeek)}
        </h2>
        <CheckInFormPanel ws={ws} mine={mine} />
      </section>
      <section className={styles.panel} aria-labelledby="checkins-title">
        <h2 id="checkins-title" className={styles.panelTitle}>
          {older ? 'Earlier check-ins' : 'Check-ins, last 4 weeks'}
        </h2>
        {shown.length === 0 ? (
          <p className={styles.muted}>No check-ins yet.</p>
        ) : (
          <CheckInList items={shown} />
        )}
        <div className={styles.saveRow}>
          <ButtonLink href={`/pods/${ws.podId}?tab=check-ins&before=${earlier}`} variant="ghost">
            Show earlier check-ins
          </ButtonLink>
          {older && (
            <ButtonLink href={`/pods/${ws.podId}?tab=check-ins`} variant="ghost">
              Back to the last 4 weeks
            </ButtonLink>
          )}
        </div>
      </section>
    </>
  );
}

/**
 * E3: which focus skills the Pod's members can contribute or are learning, from the members who share their Skills
 * row. Counts only; no names, levels, scores or suggestions (R-19).
 */
function CoveragePanel({ coverage }: { coverage: PodResult<SkillCoverage> | null }) {
  return (
    <section className={styles.panel} aria-labelledby="coverage-title" data-pod-coverage>
      <h2 id="coverage-title" className={styles.panelTitle}>
        Skills in this Pod
      </h2>
      {coverage?.kind !== 'ready' ? (
        <p className={styles.muted}>Skill coverage could not be loaded. Nothing is lost; try again shortly.</p>
      ) : (
        <>
          <dl className={styles.previewList}>
            {coverage.data.skills.map((s) => (
              <div key={s.skill} data-coverage-skill={s.skill}>
                <dt>{skillName(s.skill)}</dt>
                <dd>{coverageLine(s)}</dd>
              </div>
            ))}
          </dl>
          <p className={styles.muted} data-coverage-basis>
            {coverage.data.sharing === 0
              ? 'No member shares their skills with this Pod yet, so nothing is counted.'
              : `Counted from the ${coverage.data.sharing} of ${coverage.data.members} members who share their Skills row with their Pods or all members.`}{' '}
            Members who keep their skills private are not counted. You can share yours from{' '}
            <Link href="/settings/privacy">your privacy settings</Link>.
          </p>
        </>
      )}
    </section>
  );
}
