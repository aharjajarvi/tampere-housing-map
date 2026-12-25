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
