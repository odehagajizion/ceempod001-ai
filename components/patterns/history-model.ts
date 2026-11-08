/**
 * Append-only history (handoff §5, §8.4, §8.5): entries are never edited or removed.
 * An approved reversal is a NEW entry that names the entry it supersedes; the old entry is then shown
 * as "Superseded" but keeps its original content (handoff journey 6). Which other entries may supersede
 * is a product decision; this model only enforces that superseding is append-only and consistent.
 *
 * Pure and framework-free so it can be unit-tested (tests/unit).
 */
export interface HistoryEntry {
  id: string;
  /** ISO 8601 timestamp (UTC). Displayed in the viewer's time zone. */
  at: string;
  /** Who acted, as shown to the viewer (a name or a role such as "Guild reviewer"). */
  actor: string;
  title: string;
  detail?: string;
  /** Id of an earlier entry this one supersedes (e.g. an approved reversal). */
  supersedes?: string;
}

export interface TimelineItem extends HistoryEntry {
  /** Id of the newer entry that supersedes this one, if any. */
  supersededBy: string | null;
}

export class HistoryError extends Error {}

/** Validates the log and derives the timeline, newest first. Throws on an invalid log. */
export function deriveTimeline(entries: readonly HistoryEntry[]): TimelineItem[] {
  const byId = new Map<string, HistoryEntry>();
  for (const e of entries) {
    if (byId.has(e.id)) throw new HistoryError(`duplicate entry id ${e.id}`);
    if (Number.isNaN(Date.parse(e.at))) throw new HistoryError(`invalid timestamp on ${e.id}`);
    byId.set(e.id, e);
  }
  const supersededBy = new Map<string, string>();
  for (const e of entries) {
    if (!e.supersedes) continue;
    const target = byId.get(e.supersedes);
    if (!target) throw new HistoryError(`${e.id} supersedes unknown entry ${e.supersedes}`);
    if (e.supersedes === e.id) throw new HistoryError(`${e.id} cannot supersede itself`);
    if (Date.parse(target.at) > Date.parse(e.at)) throw new HistoryError(`${e.id} supersedes a later entry`);
    if (supersededBy.has(e.supersedes)) throw new HistoryError(`${e.supersedes} is superseded twice`);
    supersededBy.set(e.supersedes, e.id);
  }
  return [...entries]
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at) || b.id.localeCompare(a.id))
    .map((e) => ({ ...e, supersededBy: supersededBy.get(e.id) ?? null }));
}

/** Appends without mutating the original log; rejects anything that would make the log invalid. */
export function appendEntry(entries: readonly HistoryEntry[], entry: HistoryEntry): HistoryEntry[] {
  const next = [...entries, entry];
  deriveTimeline(next);
  return next;
}
