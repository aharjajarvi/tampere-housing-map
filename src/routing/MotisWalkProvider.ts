import { oneToMany } from './oneToMany';
import type { WalkProvider, WalkQuery } from './types';

/**
 * Walks along streets from a MOTIS server of one's own. Not for the hosted service, where
 * hundreds of places at once would be a bulk job.
 */
export class MotisWalkProvider implements WalkProvider {
  readonly #baseUrl: string;

  constructor(options: { baseUrl: string }) {
    this.#baseUrl = options.baseUrl;
  }

  walkTimes(
    { origin, places, maxSeconds }: WalkQuery,
    signal?: AbortSignal,
  ): Promise<(number | null)[]> {
    return oneToMany(
      this.#baseUrl,
      { mode: 'WALK', one: origin, many: places, maxSeconds, arriveBy: false },
      signal,
    );
  }
}
