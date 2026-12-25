import { score as config } from '../config';
import type { TravelTime, TravelTimes } from '../coverage/compute';
import { CoverageLoader, type CoverageState } from '../coverage/loader';
import type { RoutingProvider } from '../routing/types';
import { finnishTimeToInstant } from '../time';
import type { Destination } from './settings';

type Status = CoverageState['status'];

/** One destination: a loader and its latest result for each arrival. */
interface Entry {
  key: string;
  readonly loaders: readonly CoverageLoader[];
  readonly states: CoverageState[];
  /** Combined from all arrivals; null until they are ready. */
  times: TripTimes | null;
}

/** The best trip from one place. */
export interface TripTime extends TravelTime {
  /** From getting there to the chosen time, to within the step between arrivals. */
  readonly waitMinutes: number;
}

export type TripTimes = ReadonlyMap<string, TripTime>;

/**
 * The best trip to every destination, requested only when its place, time or date changes.
 * The engine counts the wait until exactly the time of arrival, so several arrivals in the
 * hour before the chosen time are requested to find trips without it.
 */
export class DestinationTimes {
  readonly #provider: RoutingProvider;
  /** Minutes before the chosen time, latest arrival first. */
  readonly #offsets: readonly number[];
  readonly #onChange: () => void;
  readonly #entries = new Map<string, Entry>();

  constructor(provider: RoutingProvider, stepMin: number, onChange: () => void) {
    this.#provider = provider;
    this.#offsets = arrivalOffsets(stepMin);
    this.#onChange = onChange;
  }

  /**
   * Requests what is new and forgets destinations that are gone or switched off. Arrivals
   * are on `date`, a day with a timetable.
   */
  update(destinations: readonly Destination[], date: string): void {
    const used = destinations.filter(({ transit }) => transit.enabled);
    const ids = new Set(used.map(({ id }) => id));
    for (const [id, { loaders }] of this.#entries) {
      if (ids.has(id)) continue;
      this.#entries.delete(id);
      for (const loader of loaders) loader.load(null);
    }
    for (const { id, position, time } of used) {
      const key = `${position.join()} ${date} ${time}`;
      const entry = this.#entries.get(id) ?? this.#create(id);
      if (entry.key === key) continue;
      entry.key = key;
      const arrival = finnishTimeToInstant(date, time).getTime();
      for (const [index, minutes] of this.#offsets.entries()) {
        entry.loaders[index]?.load({
          origin: position,
          time: new Date(arrival - minutes * 60_000),
          arriveBy: true,
        });
      }
    }
  }

  status(id: string): Status {
    const states = this.#entries.get(id)?.states;
    if (!states) return 'idle';
    if (states.some(({ status }) => status === 'failed')) return 'failed';
    return states.every(({ status }) => status === 'ready') ? 'ready' : 'loading';
  }

  /** Null until the travel times are there. */
  times(id: string): TripTimes | null {
    return this.#entries.get(id)?.times ?? null;
  }

  /** Asks again only for the arrivals that failed. */
  retry(id: string): void {
    const entry = this.#entries.get(id);
    for (const [index, loader] of (entry?.loaders ?? []).entries())
      if (entry?.states[index]?.status === 'failed') loader.retry();
  }

  #create(id: string): Entry {
    const states: CoverageState[] = this.#offsets.map(() => ({ status: 'idle' }));
    const entry: Entry = {
      key: '',
      states,
      times: null,
      loaders: states.map(
        (_, index) =>
          new CoverageLoader(
            this.#provider,
            (state) => {
              const before = this.status(id);
              states[index] = state;
              const ready = states.flatMap((s) => (s.status === 'ready' ? [s.times] : []));
              entry.times = ready.length === states.length ? bestTrips(ready, this.#offsets) : null;
              // Not for every one of the arrivals: whoever listens recalculates everything.
              if (this.status(id) !== before) this.#onChange();
            },
            config.transit.maxMinutes,
          ),
      ),
    };
    this.#entries.set(id, entry);
    return entry;
  }
}

export function arrivalOffsets(stepMin: number): number[] {
  const count = Math.floor(config.arrivals.windowMin / stepMin) + 1;
  return Array.from({ length: count }, (_, index) => index * stepMin);
}

/**
 * The best trip of every cell: the latest one that takes hardly longer than the shortest.
 * `results` are for arrivals `offsets` minutes before the chosen time, the latest first.
 */
export function bestTrips(
  results: readonly TravelTimes[],
  offsets: readonly number[],
): Map<string, TripTime> {
  const shortest = new Map<string, number>();
  for (const times of results)
    for (const [cell, { seconds }] of times)
      if (seconds < (shortest.get(cell) ?? Infinity)) shortest.set(cell, seconds);
  const best = new Map<string, TripTime>();
  for (const [index, times] of results.entries())
    for (const [cell, time] of times) {
      const limit = (shortest.get(cell) ?? 0) + config.arrivals.toleranceMin * 60;
      if (best.has(cell) || time.seconds > limit) continue;
      best.set(cell, { ...time, waitMinutes: offsets[index] ?? 0 });
    }
  return best;
}
