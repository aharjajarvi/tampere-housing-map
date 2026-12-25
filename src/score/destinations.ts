import type { TravelTimes } from '../coverage/compute';
import { CoverageLoader, type CoverageState } from '../coverage/loader';
import type { RoutingProvider } from '../routing/types';
import { finnishTimeToInstant } from '../time';
import type { Destination } from './settings';

/** Travel times to every destination, each requested only when its place or time changes. */
export class DestinationTimes {
  readonly #provider: RoutingProvider;
  readonly #date: string;
  readonly #onChange: () => void;
  readonly #entries = new Map<string, { loader: CoverageLoader; key: string }>();
  readonly #states = new Map<string, CoverageState>();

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
    for (const [id, { loader }] of this.#entries) {
      if (ids.has(id)) continue;
      this.#entries.delete(id);
      loader.load(null);
      this.#states.delete(id);
    }
    for (const { id, position, time } of used) {
      const key = `${position.join()} ${time}`;
      const entry = this.#entries.get(id);
      if (entry?.key === key) continue;
      const loader =
        entry?.loader ??
        new CoverageLoader(this.#provider, (state) => {
          this.#states.set(id, state);
          this.#onChange();
        });
      this.#entries.set(id, { loader, key });
      loader.load({
        origin: position,
        time: finnishTimeToInstant(this.#date, time),
        arriveBy: true,
      });
    }
  }

  status(id: string): CoverageState['status'] {
    return this.#states.get(id)?.status ?? 'idle';
  }

  /** Null until the travel times are there. */
  times(id: string): TravelTimes | null {
    const state = this.#states.get(id);
    return state?.status === 'ready' ? state.times : null;
  }

  retry(id: string): void {
    this.#entries.get(id)?.loader.retry();
  }
}
