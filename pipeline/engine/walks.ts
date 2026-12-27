import { cellToChildren, cellToLatLng } from 'h3-js';
import { coverage, walking } from '../../src/config';
import { cellsWithin } from '../../src/coverage/grid';
import { stopKey, type StopWalks } from '../../src/coverage/walks';
import { distanceMetres, type LonLat } from '../../src/geo';
import type { WalkProvider } from '../../src/routing/types';

/** Requests sent at a time. The engine is on this computer. */
const AT_ONCE = 8;
/**
 * A hexagon this close to a stop has a way to it. When none is found, its centre is by a
 * private or cut-off road, and other points in it are tried.
 */
const SURELY_NEAR_M = 500;

/** Walks along streets from every stop to the hexagons around it. */
export async function buildStopWalks(
  provider: WalkProvider,
  positions: readonly LonLat[],
): Promise<StopWalks> {
  const stops = new Map(positions.map((position) => [stopKey(position), position]));
  const maxSeconds = walking.maxStreetEgressSec;
  const found = new Map<string, Map<string, number>>();
  const reached = new Set<string>();
  /** Hexagons near stops, with those stops. */
  const near = new Map<string, string[]>();

  await inParallel([...stops], AT_ONCE, async ([key, origin]) => {
    const cells = cellsWithin(origin, maxSeconds * walking.engineMaxMetresPerSec);
    const times = await provider.walkTimes({ origin, places: cells.map(centreOf), maxSeconds });
    const walks = new Map<string, number>();
    for (const [index, cell] of cells.entries()) {
      const seconds = times[index] ?? null;
      if (seconds !== null) {
        walks.set(cell, seconds);
        reached.add(cell);
      }
      if (distanceMetres(origin, centreOf(cell)) <= SURELY_NEAR_M)
        near.set(cell, [...(near.get(cell) ?? []), key]);
    }
    found.set(key, walks);
  });

  const cutOff = [...near].filter(([cell]) => !reached.has(cell));
  await inParallel(cutOff, AT_ONCE, async ([cell, keys]) => {
    const places = cellToChildren(cell, coverage.h3Resolution + 1).map(centreOf);
    for (const key of keys) {
      const origin = stops.get(key);
      if (!origin) continue;
      const times = (await provider.walkTimes({ origin, places, maxSeconds }))
        .filter((seconds) => seconds !== null)
        .sort((a, b) => a - b);
      const middle = times[Math.floor(times.length / 2)];
      if (middle !== undefined) found.get(key)?.set(cell, middle);
    }
  });

  const indexes = new Map<string, number>();
  const indexOf = (cell: string) => {
    const index = indexes.get(cell) ?? indexes.size;
    indexes.set(cell, index);
    return index;
  };
  const packed = [...stops.keys()].map((key) => [
    key,
    [...(found.get(key) ?? [])].flatMap(([cell, seconds]) => [indexOf(cell), Math.round(seconds)]),
  ]);
  return { stops: Object.fromEntries(packed) as StopWalks['stops'], cells: [...indexes.keys()] };
}

export function centreOf(cell: string): LonLat {
  const [lat, lon] = cellToLatLng(cell);
  return [lon, lat];
}

export async function inParallel<T>(
  items: readonly T[],
  atOnce: number,
  work: (item: T) => Promise<void>,
): Promise<void> {
  const left = items.values();
  await Promise.all(
    Array.from({ length: atOnce }, async () => {
      // All share one iterator, so each item is taken once.
      for (const item of left) await work(item);
    }),
  );
}
