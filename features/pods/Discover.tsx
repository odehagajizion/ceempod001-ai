'use client';

import Link from 'next/link';
import { useId, useMemo, useState } from 'react';
import { AppIcon } from '@/components/ui/AppIcon';
import { Button, ButtonLink } from '@/components/ui/Button';
import { EmptyState, StatusChip } from '@/components/ui/Display';
import { Checkbox, SelectField, TextField } from '@/components/ui/Field';
import {
  AREA_OPTIONS,
  NO_FILTERS,
  RHYTHM_OPTIONS,
  WEEKLY_TIME_OPTIONS,
  activeFilterCount,
  filterPods,
  labelOf,
  openSeats,
  type DiscoverFilters,
  type Loaded,
  type PodListing,
} from '@/lib/pods';
import styles from './pods.module.css';

/**
 * Discover: open Pods with filters (UI-1B). The filters work in the browser over whatever listings the
 * loader returns. Listings are not connected yet, so the results say so instead of showing examples.
 */
export function DiscoverPods({ result }: { result: Loaded<PodListing[]> }) {
  const [filters, setFilters] = useState<DiscoverFilters>(NO_FILTERS);
  const listings = useMemo(() => (result.kind === 'ready' ? result.data : []), [result]);
  const shown = useMemo(() => filterPods(listings, filters), [listings, filters]);
  const active = activeFilterCount(filters);
  const resultsId = useId();
  const set = (patch: Partial<DiscoverFilters>) => setFilters((f) => ({ ...f, ...patch }));

  return (
    <section className={styles.block} aria-labelledby="open-title">
      <h2 id="open-title" className={styles.blockTitle}>
        Open Pods
      </h2>
      <form
        className={styles.filters}
        role="search"
        aria-label="Filter open Pods"
        aria-controls={resultsId}
        onSubmit={(e) => e.preventDefault()}
      >
        <TextField
          label="Search"
          type="search"
          placeholder="Name or purpose"
          value={filters.query}
          onChange={(e) => set({ query: e.target.value })}
        />
        <SelectField
          label="Area"
          value={filters.area}
          onChange={(e) => set({ area: e.target.value })}
        >
          <option value="">Any area</option>
          {AREA_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Time"
          value={filters.weeklyTime}
          onChange={(e) => set({ weeklyTime: e.target.value })}
        >
          <option value="">Any amount of time</option>
          {WEEKLY_TIME_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </SelectField>
        <div className={styles.filterEnd}>
          <Checkbox
            label="Only Pods with open places"
            checked={filters.openOnly}
            onChange={(e) => set({ openOnly: e.target.checked })}
          />
          {active > 0 && (
            <Button variant="ghost" onClick={() => setFilters(NO_FILTERS)}>
              Clear {active} {active === 1 ? 'filter' : 'filters'}
            </Button>
          )}
        </div>
      </form>

      <div id={resultsId} className={styles.results} aria-live="polite">
        {result.kind !== 'ready' ? (
          <EmptyState
            icon="pods"
            title="No open Pods can be shown yet"
            headingLevel={3}
            action={<ButtonLink href="/pods/new">Start a Pod</ButtonLink>}
          >
            <p data-backend-notice>
              Pod listings are not connected yet, so there is nothing to search. No examples are
              shown in their place. You can still describe a Pod you would like to start.
            </p>
          </EmptyState>
        ) : shown.length === 0 ? (
          <EmptyState
            icon="filter"
            title={listings.length === 0 ? 'No open Pods right now' : 'No Pods match these filters'}
            headingLevel={3}
            action={
              listings.length === 0 ? (
                <ButtonLink href="/pods/new">Start a Pod</ButtonLink>
              ) : (
                <Button variant="secondary" onClick={() => setFilters(NO_FILTERS)}>
                  Clear filters
                </Button>
              )
            }
          >
            <p>
              {listings.length === 0 ? 'Start one and others can join it.' : 'Try fewer filters.'}
            </p>
          </EmptyState>
        ) : (
          <>
            <p className={styles.muted}>
              {shown.length} {shown.length === 1 ? 'Pod' : 'Pods'}
            </p>
            <ul className={styles.cards}>
              {shown.map((p) => (
                <li key={p.id} className={styles.card}>
                  <h3 className={styles.itemTitle}>
                    <Link href={`/pods/${p.id}`} className={styles.cardLink}>
                      {p.name}
                    </Link>
                  </h3>
                  <p>{p.purpose}</p>
                  <p className={styles.memberMeta}>
                    {labelOf(WEEKLY_TIME_OPTIONS, p.weeklyTime)} ·{' '}
                    {labelOf(RHYTHM_OPTIONS, p.rhythm)}
                  </p>
                  <p className={styles.memberMeta}>
                    <AppIcon name="user" size={16} /> {p.memberCount} of {p.size} ·{' '}
                    {openSeats(p) > 0 ? `${openSeats(p)} open` : 'Full'}
                  </p>
                  <ul className={styles.chips} aria-label="Areas">
                    {p.areas.map((a) => (
                      <li key={a}>
                        <StatusChip tone="info" icon={null}>
                          {labelOf(AREA_OPTIONS, a)}
                        </StatusChip>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
