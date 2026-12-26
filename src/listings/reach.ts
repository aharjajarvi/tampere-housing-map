import { coverage as config } from '../config';
import type { Coverage } from '../coverage';
import { describe } from '../coverage/describe';
import { strings } from '../strings';
import { formatDate } from '../time';
import type { Listing } from './types';

/** Travel time between a home and the place chosen for the travel-time map. */
export interface HomeReach {
  /** Infinite beyond the longest time that is worked out. */
  readonly seconds: number;
  readonly text: string;
}

/** Null for a home that is not on the map. */
export type ReachOf = (listing: Listing) => HomeReach | null;

/** Null while there are no travel times. */
export function reachFrom(coverage: Coverage): ReachOf | null {
  if (coverage.status !== 'ready') return null;
  return ({ position }) => {
    if (!position) return null;
    const time = coverage.travelTimeAt(position);
    return time
      ? { seconds: time.seconds, text: describe(time) }
      : { seconds: Infinity, text: strings.beyondMaximum(config.maxTravelTimeSec / 60) };
  };
}

/** What the travel-time filter does, or why it cannot be used. */
export function describeReach({ status, settings, placeCount }: Coverage): string {
  if (placeCount === 0) return strings.reachNeedsPlace;
  if (status === 'loading') return strings.reachLoading;
  if (status !== 'ready') return strings.reachFailed;
  const { maxMinutes, arriveBy, time, date } = settings;
  return strings.withinReach(maxMinutes, placeCount, arriveBy, time, formatDate(date));
}
