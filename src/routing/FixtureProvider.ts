import { attributions } from '../attributions';
import { parseReachable } from './motisResponse';
import type { ReachedStop, ReachQuery, RoutingProvider } from './types';

/**
 * Answers every query with one recorded response, for tests and offline work:
 * departure from Keskustori on Tuesday 12 January 2027 at 08:00 Finnish time.
 * Only `maxMinutes` has an effect; origin, time and `arriveBy` are ignored.
 */
export class FixtureProvider implements RoutingProvider {
  readonly id = 'fixture';
  readonly attribution = attributions.transitous;

  async reachableStops(query: ReachQuery, signal?: AbortSignal): Promise<ReachedStop[]> {
    const recorded = await import('./fixtures/keskustori-2027-01-12T0600Z.json');
    signal?.throwIfAborted();
    return parseReachable(recorded.default).filter(
      (stop) => stop.durationSec <= query.maxMinutes * 60,
    );
  }
}
