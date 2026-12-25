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
  times: TravelTimes | null;
}

/**
 * Typical travel times to every destination, each requested only when its place or
 * time changes. A single arrival would count the wait until exactly that minute, so
 * several arrivals around it are requested and the middle time of each place is used.
 */
export class DestinationTimes {
  readonly #provider: RoutingProvider;
  readonly #date: string;
  readonly #onChange: () => void;
  readonly #entries = new Map<string, Entry>();

  /** Arrivals are on `date`, a day with a timetable. */
  constructor(provider: RoutingProvider, date: string, onChange: () => void) {
    this.#provider = provider;
    this.#date = date;
    this.#onChange = onChange;
  }

  /** Requests what is new and forgets destinations that are gone or switched off. */
  update(destinations: readonly Destination[]): void {
    const used = destinations.filter(({ transit }) => transit.enabled);
    const ids = new Set(used.map(({ id }) => id));
    for (const [id, { loaders }] of this.#entries) {
      if (ids.has(id)) continue;
      this.#entries.delete(id);
      for (const loader of loaders) loader.load(null);
    }
    for (const { id, position, time } of used) {
      const key = `${position.join()} ${time}`;
      const entry = this.#entries.get(id) ?? this.#create(id);
      if (entry.key === key) continue;
      entry.key = key;
      const arrival = finnishTimeToInstant(this.#date, time).getTime();
      for (const [index, minutes] of config.arrivalOffsetsMin.entries()) {
        entry.loaders[index]?.load({
          origin: position,
          time: new Date(arrival + minutes * 60_000),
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
  times(id: string): TravelTimes | null {
    return this.#entries.get(id)?.times ?? null;
  }

  /** Asks again only for the arrivals that failed. */
  retry(id: string): void {
    const entry = this.#entries.get(id);
    for (const [index, loader] of (entry?.loaders ?? []).entries())
      if (entry?.states[index]?.status === 'failed') loader.retry();
  }

  #create(id: string): Entry {
    const states: CoverageState[] = config.arrivalOffsetsMin.map(() => ({ status: 'idle' }));
    const entry: Entry = {
      key: '',
      states,
      times: null,
      loaders: states.map(
        (_, index) =>
          new CoverageLoader(
            this.#provider,
            (state) => {
              states[index] = state;
              const ready = states.flatMap((s) => (s.status === 'ready' ? [s.times] : []));
              entry.times = ready.length === states.length ? middleTimes(ready) : null;
              this.#onChange();
            },
            config.transit.maxMinutes,
          ),
      ),
    };
    this.#entries.set(id, entry);
    return entry;
  }
}

/**
 * The middle time of every cell. A cell missing from a result is beyond the maximum
 * there; one that is missing from most of them is left out.
 */
export function middleTimes(results: readonly TravelTimes[]): TravelTimes {
  const byCell = new Map<string, TravelTime[]>();
  for (const times of results)
    for (const [cell, time] of times) {
      const known = byCell.get(cell);
      if (known) known.push(time);
      else byCell.set(cell, [time]);
    }
  const middle = new Map<string, TravelTime>();
  for (const [cell, known] of byCell) {
    known.sort((a, b) => a.seconds - b.seconds);
    // Missing times sort last, so the position holds without filling them in.
    const time = known[Math.floor(results.length / 2)];
    if (time) middle.set(cell, time);
  }
  return middle;
}
