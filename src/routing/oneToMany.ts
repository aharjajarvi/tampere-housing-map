import type { LonLat } from '../geo';

const TIMEOUT_MS = 30_000;
/** Metres from a place to the nearest street; the engine's own upper limit. */
export const MAX_MATCHING_DISTANCE = 250;

/** The engine's names for them. */
export const vehicleModes = { bike: 'BIKE', car: 'CAR' } as const;

export interface StreetQuery {
  readonly mode: 'CAR' | 'BIKE' | 'WALK';
  readonly one: LonLat;
  readonly many: readonly LonLat[];
  readonly maxSeconds: number;
  /** From the many to the one. */
  readonly arriveBy: boolean;
}

/**
 * Seconds along the streets between one place and each of many, in order, from a MOTIS
 * server of one's own. Null when there is no way within the limit, or no street nearby.
 */
export async function oneToMany(
  baseUrl: string,
  { mode, one, many, maxSeconds, arriveBy }: StreetQuery,
  signal?: AbortSignal,
): Promise<(number | null)[]> {
  if (many.length === 0) return [];
  const response = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/v1/one-to-many`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      one: formatPlace(one),
      many: many.map((place) => formatPlace(place)),
      mode,
      max: maxSeconds,
      maxMatchingDistance: MAX_MATCHING_DISTANCE,
      arriveBy,
    }),
    signal: withTimeout(signal),
  });
  if (!response.ok) throw new Error(`The routing engine returned ${response.status}`);
  const body: unknown = await response.json();
  if (!Array.isArray(body) || body.length !== many.length) {
    throw new Error('Unexpected response from the routing engine');
  }
  // Places without a route come back as empty objects.
  return body.map((entry: { duration?: unknown } | null) =>
    typeof entry?.duration === 'number' ? entry.duration : null,
  );
}

export function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

/** Latitude first. */
export function formatPlace([lon, lat]: LonLat, separator = ';'): string {
  return `${lat.toFixed(5)}${separator}${lon.toFixed(5)}`;
}
