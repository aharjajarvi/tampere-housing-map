import { coverage } from '../config';
import type { TravelTime, TravelTimes } from './compute';

/** The departures of a window that starts at `time`, or the arrivals of one that ends at it. */
export function windowStarts(time: Date, arriveBy: boolean): Date[] {
  const { minutes, stepMin } = coverage.window;
  const direction = arriveBy ? -1 : 1;
  return Array.from(
    { length: Math.floor(minutes / stepMin) + 1 },
    (_, index) => new Date(time.getTime() + direction * index * stepMin * 60_000),
  );
}

/**
 * The median travel time of every cell, with the transfers of the trip it belongs to. A cell that
 * is out of reach in half of the results or more has none.
 */
export function typicalTimes(results: readonly TravelTimes[]): TravelTimes {
  const [only] = results;
  if (results.length === 1 && only) return only;
  const byCell = new Map<string, TravelTime[]>();
  for (const times of results)
    for (const [cell, time] of times) {
      const known = byCell.get(cell);
      if (known) known.push(time);
      else byCell.set(cell, [time]);
    }
  const middle = Math.floor(results.length / 2);
  const typical = new Map<string, TravelTime>();
  for (const [cell, times] of byCell) {
    // Those out of reach would come last.
    if (times.length <= middle) continue;
    const time = times.sort((a, b) => a.seconds - b.seconds)[middle];
    if (time) typical.set(cell, time);
  }
  return typical;
}
