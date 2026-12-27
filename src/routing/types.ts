import type { LonLat } from '../geo';

export interface ReachQuery {
  readonly origin: LonLat;
  /** Departure, or arrival when `arriveBy` is true. */
  readonly time: Date;
  /** Upper bound requested from the engine. */
  readonly maxMinutes: number;
  readonly arriveBy?: boolean;
}

export interface ReachedStop {
  readonly id: string;
  readonly name: string;
  readonly position: LonLat;
  /** Between the origin and the stop, including the walk at the origin. */
  readonly durationSec: number;
  /** Null when the stop is reached by walking only. */
  readonly transfers: number | null;
}

/** The only way the app talks to a routing engine (spec section 6.2). */
export interface RoutingProvider {
  readonly id: string;
  /** HTML, shown on the map while results from this provider are visible. */
  readonly attribution: string;
  /**
   * Stops reachable within the limit. A time outside the engine's timetable is
   * not an error: the result then holds only stops within walking distance.
   */
  reachableStops(query: ReachQuery, signal?: AbortSignal): Promise<ReachedStop[]>;
}

/** By a vehicle of one's own. */
export const vehicles = ['bike', 'car'] as const;
export type Vehicle = (typeof vehicles)[number];

export interface StreetTimesQuery {
  readonly destination: LonLat;
  readonly origins: readonly LonLat[];
  readonly maxMinutes: number;
}

export interface StreetRouteQuery {
  readonly origin: LonLat;
  readonly destination: LonLat;
  readonly maxMinutes: number;
}

/** One ride or drive, without traffic. */
export interface StreetRoute {
  readonly seconds: number;
  readonly metres: number;
  readonly path: readonly LonLat[];
}

/** Times by bike or by car, whichever the provider is for. They need an engine of one's own (spec section 6.7). */
export interface StreetProvider {
  /** HTML, shown on the map while results from this provider are visible. */
  readonly attribution: string;
  /**
   * Seconds to the destination from each origin, in order, without traffic.
   * Null when there is no route within the limit, or no road nearby.
   */
  times(query: StreetTimesQuery, signal?: AbortSignal): Promise<(number | null)[]>;
  /** The way behind one of those times. Null when there is none. */
  route(query: StreetRouteQuery, signal?: AbortSignal): Promise<StreetRoute | null>;
}

export interface TripQuery {
  readonly origin: LonLat;
  readonly destination: LonLat;
  readonly arriveBy: Date;
  /** Trips that leave longer before `arriveBy` do not count. */
  readonly maxMinutes: number;
}

export interface WalkQuery {
  readonly origin: LonLat;
  readonly places: readonly LonLat[];
  readonly maxSeconds: number;
}

/** Walks along streets, which need an engine of one's own (spec section 6.3). */
export interface WalkProvider {
  /** Seconds to each place, in order. Null when there is no way within the limit, or no street nearby. */
  walkTimes(query: WalkQuery, signal?: AbortSignal): Promise<(number | null)[]>;
}

export type TripMode = 'walk' | 'tram' | 'bus' | 'train' | 'other';

/** One walk or ride. */
export interface TripLeg {
  readonly mode: TripMode;
  /** For example "8B"; empty for walks. */
  readonly line: string;
  /** Names of stops. At the ends of the trip they mean nothing. */
  readonly from: string;
  readonly to: string;
  readonly start: Date;
  readonly end: Date;
  readonly path: readonly LonLat[];
}

export interface Trip {
  readonly start: Date;
  readonly end: Date;
  readonly legs: readonly TripLeg[];
}

/** Single trips by public transport, which need an engine of one's own (spec section 6.2). */
export interface TripProvider {
  /** HTML, shown on the map while results from this provider are visible. */
  readonly attribution: string;
  /** The last trip that arrives in time; null when there is none. */
  trip(query: TripQuery, signal?: AbortSignal): Promise<Trip | null>;
}
