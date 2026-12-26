import { coverage } from '../config';
import type { LonLat } from '../geo';
import type { RoutingProvider } from '../routing/types';
import { computeTravelTimes, type TravelTimes } from './compute';
import { typicalTimes, windowStarts } from './typical';
import type { StreetWalks } from './walks';

/** What travel times are computed for. */
export interface Departure {
  readonly origin: LonLat;
  /** Departure, or arrival when `arriveBy` is true. */
  readonly time: Date;
  readonly arriveBy: boolean;
  /** The typical time over an hour of departures, or of arrivals, rather than that of one. */
  readonly isTypical?: boolean;
}

export interface LoaderOptions {
  readonly maxMinutes?: number;
  /** Null when walks have to be estimated. */
  readonly walks?: StreetWalks | null;
}

export type CoverageState =
  | { readonly status: 'idle' | 'loading' | 'failed' }
  | { readonly status: 'ready'; readonly times: TravelTimes };

const DEBOUNCE_MS = 300;
const MAX_CACHED = 30;

/**
 * Turns departures into travel times, with as few routing requests as possible:
 * quick changes are merged, results are cached, and a request that is no longer
 * needed is cancelled.
 */
export class CoverageLoader {
  readonly #provider: RoutingProvider;
  readonly #onState: (state: CoverageState) => void;
  readonly #maxMinutes: number;
  readonly #walks: StreetWalks | null;
  readonly #cache = new Map<string, TravelTimes>();
  #departure: Departure | null = null;
  #pending: AbortController | null = null;

  constructor(
    provider: RoutingProvider,
    onState: (state: CoverageState) => void,
    { maxMinutes = coverage.maxTravelTimeSec / 60, walks = null }: LoaderOptions = {},
  ) {
    this.#maxMinutes = maxMinutes;
    this.#walks = walks;
    this.#provider = provider;
    this.#onState = onState;
  }

  /** Null clears the coverage. */
  load(departure: Departure | null): void {
    this.#pending?.abort();
    this.#pending = null;
    this.#departure = departure;
    if (!departure) {
      this.#onState({ status: 'idle' });
      return;
    }
    const key = cacheKey(departure);
    const cached = this.#cache.get(key);
    if (cached) {
      this.#remember(key, cached);
      this.#onState({ status: 'ready', times: cached });
      return;
    }
    const pending = new AbortController();
    this.#pending = pending;
    this.#onState({ status: 'loading' });
    const timer = setTimeout(() => void this.#request(departure, key, pending.signal), DEBOUNCE_MS);
    pending.signal.addEventListener('abort', () => clearTimeout(timer));
  }

  retry(): void {
    this.load(this.#departure);
  }

  async #request(
    { origin, time, arriveBy, isTypical }: Departure,
    key: string,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      // Always the maximum, so that the slider never needs another request.
      const maxMinutes = this.#maxMinutes;
      const walks = this.#walks;
      const [fromOrigin, ...answers] = await Promise.all([
        walks?.fromPlace(origin, maxMinutes * 60) ?? null,
        ...(isTypical ? windowStarts(time, arriveBy) : [time]).map((at) =>
          this.#provider.reachableStops({ origin, time: at, arriveBy, maxMinutes }, signal),
        ),
      ]);
      if (signal.aborted) return;
      const known = walks && {
        fromOrigin,
        fromStop: (position: LonLat) => walks.fromStop(position),
      };
      const times = typicalTimes(
        answers.map((stops) => computeTravelTimes(origin, stops, maxMinutes * 60, known)),
      );
      this.#remember(key, times);
      this.#onState({ status: 'ready', times });
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      this.#onState({ status: 'failed' });
    }
  }

  /** Keeps the most recently used results. */
  #remember(key: string, times: TravelTimes): void {
    this.#cache.delete(key);
    this.#cache.set(key, times);
    const [oldest] = this.#cache.keys();
    if (this.#cache.size > MAX_CACHED && oldest !== undefined) this.#cache.delete(oldest);
  }
}

/** Five decimals is about a metre, which is also what the provider sends. */
function cacheKey({ origin, time, arriveBy, isTypical = false }: Departure): string {
  const place = origin.map((value) => value.toFixed(5));
  return [...place, time.toISOString(), arriveBy, isTypical].join(' ');
}
