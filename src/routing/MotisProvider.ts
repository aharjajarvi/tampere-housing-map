import { coverage } from '../config';
import { parseReachable } from './motisResponse';
import type { ReachedStop, ReachQuery, RoutingProvider } from './types';

const TIMEOUT_MS = 15_000;

/** Calls a MOTIS server (2.9 or newer), hosted or local. */
export class MotisProvider implements RoutingProvider {
  readonly id = 'motis';
  readonly attribution: string;
  readonly #endpoint: string;
  readonly #hasRoutedTransfers: boolean;

  /**
   * With `hasRoutedTransfers`, changes on foot follow streets. A server that imports only
   * the timetables used here needs it: the timetables alone list too few such walks.
   */
  constructor(options: { baseUrl: string; attribution: string; hasRoutedTransfers?: boolean }) {
    this.attribution = options.attribution;
    this.#hasRoutedTransfers = options.hasRoutedTransfers ?? false;
    this.#endpoint = `${options.baseUrl.replace(/\/+$/, '')}/api/v6/one-to-all`;
  }

  async reachableStops(query: ReachQuery, signal?: AbortSignal): Promise<ReachedStop[]> {
    // The hosted server does not enforce a limit, and long travel times return
    // most of Europe.
    if (!(query.maxMinutes > 0 && query.maxMinutes * 60 <= coverage.maxTravelTimeSec)) {
      throw new RangeError(`Travel time out of range: ${query.maxMinutes} minutes`);
    }
    const [lon, lat] = query.origin;
    const parameters = new URLSearchParams({
      one: `${lat.toFixed(5)},${lon.toFixed(5)}`,
      time: query.time.toISOString(),
      maxTravelTime: String(query.maxMinutes),
      arriveBy: String(query.arriveBy ?? false),
      // Plan from the timetable, not from today's delays and cancellations.
      realtimeMode: 'OFF',
      ...(this.#hasRoutedTransfers ? { useRoutedTransfers: 'true' } : {}),
    });
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const response = await fetch(`${this.#endpoint}?${parameters}`, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new Error(`The routing service returned ${response.status}`);
    return parseReachable(await response.json());
  }
}
