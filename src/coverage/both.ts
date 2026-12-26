import type { TravelTime, TravelTimes } from './compute';
import type { CoverageState } from './loader';

/** What the requests for one or two places come to together. */
export function combineStates(states: readonly CoverageState[]): CoverageState {
  for (const status of ['failed', 'loading', 'idle'] as const)
    if (states.some((state) => state.status === status)) return { status };
  const [first, second] = states.flatMap((state) =>
    state.status === 'ready' ? [state.times] : [],
  );
  if (!first) return { status: 'idle' };
  return { status: 'ready', times: second ? bothTimes(first, second) : first };
}

/**
 * Cells within reach of both places, with the longer of the two travel times and the larger of
 * the two numbers of transfers.
 */
export function bothTimes(first: TravelTimes, second: TravelTimes): TravelTimes {
  const both = new Map<string, TravelTime>();
  for (const [cell, one] of first) {
    const other = second.get(cell);
    if (!other) continue;
    both.set(cell, {
      seconds: Math.max(one.seconds, other.seconds),
      transfers:
        one.transfers === null || other.transfers === null
          ? (one.transfers ?? other.transfers)
          : Math.max(one.transfers, other.transfers),
    });
  }
  return both;
}
