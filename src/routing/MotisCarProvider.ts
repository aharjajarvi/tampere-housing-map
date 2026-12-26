import type { LonLat } from '../geo';
import { decodePolyline } from './polyline';
import type { CarQuery, CarRoute, CarRouteQuery, CarRoutingProvider } from './types';

const TIMEOUT_MS = 30_000;
/** Metres from a place to the nearest road; the engine's own upper limit. */
const MAX_MATCHING_DISTANCE = 250;

/**
 * Car times from a MOTIS server of one's own, set up as in `routing-engine/`. Not for
 * the hosted service, where thousands of places at once would be a bulk job.
 */
export class MotisCarProvider implements CarRoutingProvider {
  readonly attribution: string;
  readonly #baseUrl: string;

  constructor(options: { baseUrl: string; attribution: string }) {
    this.attribution = options.attribution;
    this.#baseUrl = options.baseUrl.replace(/\/+$/, '');
  }

  async carTimes(
    { destination, origins, maxMinutes }: CarQuery,
    signal?: AbortSignal,
  ): Promise<(number | null)[]> {
    const response = await fetch(`${this.#baseUrl}/api/v1/one-to-many`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        one: format(destination),
        many: origins.map((origin) => format(origin)),
        mode: 'CAR',
        max: maxMinutes * 60,
        maxMatchingDistance: MAX_MATCHING_DISTANCE,
        // From the many to the one.
        arriveBy: true,
      }),
      signal: withTimeout(signal),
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

  async route(
    { origin, destination, maxMinutes }: CarRouteQuery,
    signal?: AbortSignal,
  ): Promise<CarRoute | null> {
    const parameters = new URLSearchParams({
      fromPlace: format(origin, ','),
      toPlace: format(destination, ','),
      directModes: 'CAR',
      // No public transport.
      transitModes: '',
      maxDirectTime: String(maxMinutes * 60),
      maxMatchingDistance: String(MAX_MATCHING_DISTANCE),
      // Without `arriveBy`: with it, times differ from those of `carTimes` by up to 90 s.
    });
    const response = await fetch(`${this.#baseUrl}/api/v6/plan?${parameters}`, {
      signal: withTimeout(signal),
    });
    if (!response.ok) throw new Error(`The car routing engine returned ${response.status}`);
    return parseCarRoute(await response.json());
  }
}

export function parseCarRoute(body: unknown): CarRoute | null {
  const direct = (body as { direct?: unknown } | null)?.direct;
  if (!Array.isArray(direct)) throw new Error('Unexpected response from the car routing engine');
  const [route] = direct as readonly { legs?: readonly CarLeg[] }[];
  if (!route) return null;
  const leg = route.legs?.find(({ mode }) => mode === 'CAR');
  const { duration, distance, legGeometry } = leg ?? {};
  if (
    typeof duration !== 'number' ||
    typeof distance !== 'number' ||
    typeof legGeometry?.points !== 'string'
  )
    throw new Error('Unexpected route from the car routing engine');
  const { points, precision } = legGeometry;
  const digits = typeof precision === 'number' ? precision : 6;
  return { seconds: duration, metres: distance, path: decodePolyline(points, digits) };
}

/** Not checked yet. */
interface CarLeg {
  readonly mode?: unknown;
  readonly duration?: unknown;
  readonly distance?: unknown;
  readonly legGeometry?: { readonly points?: unknown; readonly precision?: unknown };
}

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

function format([lon, lat]: LonLat, separator = ';'): string {
  return `${lat.toFixed(5)}${separator}${lon.toFixed(5)}`;
}
