import {
  formatPlace,
  MAX_MATCHING_DISTANCE,
  oneToMany,
  vehicleModes,
  withTimeout,
} from './oneToMany';
import { decodePolyline } from './polyline';
import type {
  StreetProvider,
  StreetRoute,
  StreetRouteQuery,
  StreetTimesQuery,
  Vehicle,
} from './types';

/**
 * Times by car or bike from a MOTIS server of one's own, set up as in `routing-engine/`. Not for
 * the hosted service, where thousands of places at once would be a bulk job.
 */
export class MotisStreetProvider implements StreetProvider {
  readonly attribution: string;
  readonly #baseUrl: string;
  readonly #mode: 'BIKE' | 'CAR';

  constructor(options: { baseUrl: string; attribution: string; vehicle: Vehicle }) {
    this.#mode = vehicleModes[options.vehicle];
    this.attribution = options.attribution;
    this.#baseUrl = options.baseUrl.replace(/\/+$/, '');
  }

  async times(
    { destination, origins, maxMinutes }: StreetTimesQuery,
    signal?: AbortSignal,
  ): Promise<(number | null)[]> {
    const streets = {
      mode: this.#mode,
      one: destination,
      many: origins,
      arriveBy: true,
    } as const;
    return oneToMany(this.#baseUrl, { ...streets, maxSeconds: maxMinutes * 60 }, signal);
  }

  async route(
    { origin, destination, maxMinutes }: StreetRouteQuery,
    signal?: AbortSignal,
  ): Promise<StreetRoute | null> {
    const parameters = new URLSearchParams({
      fromPlace: formatPlace(origin, ','),
      toPlace: formatPlace(destination, ','),
      directModes: this.#mode,
      // No public transport.
      transitModes: '',
      maxDirectTime: String(maxMinutes * 60),
      maxMatchingDistance: String(MAX_MATCHING_DISTANCE),
      // Without `arriveBy`: with it, times differ from those of `times` by up to 90 s.
    });
    const response = await fetch(`${this.#baseUrl}/api/v6/plan?${parameters}`, {
      signal: withTimeout(signal),
    });
    if (!response.ok) throw new Error(`The routing engine returned ${response.status}`);
    return parseStreetRoute(await response.json(), this.#mode);
  }
}

export function parseStreetRoute(body: unknown, expected: 'BIKE' | 'CAR'): StreetRoute | null {
  const direct = (body as { direct?: unknown } | null)?.direct;
  if (!Array.isArray(direct)) throw new Error('Unexpected response from the routing engine');
  const [route] = direct as readonly { legs?: readonly StreetLeg[] }[];
  if (!route) return null;
  const leg = route.legs?.find(({ mode }) => mode === expected);
  const { duration, distance, legGeometry } = leg ?? {};
  if (
    typeof duration !== 'number' ||
    typeof distance !== 'number' ||
    typeof legGeometry?.points !== 'string'
  )
    throw new Error('Unexpected route from the routing engine');
  const { points, precision } = legGeometry;
  const digits = typeof precision === 'number' ? precision : 6;
  return { seconds: duration, metres: distance, path: decodePolyline(points, digits) };
}

/** Not checked yet. */
interface StreetLeg {
  readonly mode?: unknown;
  readonly duration?: unknown;
  readonly distance?: unknown;
  readonly legGeometry?: { readonly points?: unknown; readonly precision?: unknown };
}
