import type { LonLat } from '../geo';
import type { CarQuery, CarRoutingProvider } from './types';

const TIMEOUT_MS = 30_000;
/** Metres from a place to the nearest road; the engine's own upper limit. */
const MAX_MATCHING_DISTANCE = 250;

/**
 * Car times from a MOTIS server of one's own, set up as in `routing-engine/`. Not for
 * the hosted service, where thousands of places at once would be a bulk job.
 */
export class MotisCarProvider implements CarRoutingProvider {
  readonly attribution: string;
  readonly #endpoint: string;

  constructor(options: { baseUrl: string; attribution: string }) {
    this.attribution = options.attribution;
    this.#endpoint = `${options.baseUrl.replace(/\/+$/, '')}/api/v1/one-to-many`;
  }

  async carTimes(
    { destination, origins, maxMinutes }: CarQuery,
    signal?: AbortSignal,
  ): Promise<(number | null)[]> {
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const response = await fetch(this.#endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        one: format(destination),
        many: origins.map(format),
        mode: 'CAR',
        max: maxMinutes * 60,
        maxMatchingDistance: MAX_MATCHING_DISTANCE,
        // From the many to the one.
        arriveBy: true,
      }),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new Error(`The car routing engine returned ${response.status}`);
    const body: unknown = await response.json();
    if (!Array.isArray(body) || body.length !== origins.length) {
      throw new Error('Unexpected response from the car routing engine');
    }
    // Places without a route come back as empty objects.
    return body.map((entry: { duration?: unknown } | null) =>
      typeof entry?.duration === 'number' ? entry.duration : null,
    );
  }
}

function format([lon, lat]: LonLat): string {
  return `${lat.toFixed(5)};${lon.toFixed(5)}`;
}
