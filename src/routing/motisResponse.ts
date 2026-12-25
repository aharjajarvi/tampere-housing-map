import type { ReachedStop } from './types';

/** The parts of MOTIS's `Reachable` schema that the app uses. */
interface MotisReachable {
  readonly all: readonly {
    readonly place: {
      readonly name: string;
      readonly stopId?: string;
      readonly lat: number;
      readonly lon: number;
    };
    /** Whole minutes. */
    readonly duration: number;
    /** Connections used; 0 means walking only. */
    readonly k: number;
  }[];
}

export function parseReachable(body: unknown): ReachedStop[] {
  if (!isReachable(body)) throw new Error('Unexpected response from the routing service');
  return body.all.map(({ place, duration, k }) => ({
    id: place.stopId ?? `${place.lat},${place.lon}`,
    name: place.name,
    position: [place.lon, place.lat],
    durationSec: duration * 60,
    transfers: k === 0 ? null : k - 1,
  }));
}

function isReachable(body: unknown): body is MotisReachable {
  return typeof body === 'object' && body !== null && 'all' in body && Array.isArray(body.all);
}
