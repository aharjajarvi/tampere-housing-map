import { formatPlace, MAX_MATCHING_DISTANCE, oneToMany, withTimeout } from './oneToMany';
import { decodePolyline } from './polyline';
import type { CarQuery, CarRoute, CarRouteQuery, CarRoutingProvider } from './types';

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
    const streets = { mode: 'CAR', one: destination, many: origins, arriveBy: true } as const;
    return oneToMany(this.#baseUrl, { ...streets, maxSeconds: maxMinutes * 60 }, signal);
  }

  async route(
    { origin, destination, maxMinutes }: CarRouteQuery,
    signal?: AbortSignal,
  ): Promise<CarRoute | null> {
    const parameters = new URLSearchParams({
      fromPlace: formatPlace(origin, ','),
      toPlace: formatPlace(destination, ','),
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
