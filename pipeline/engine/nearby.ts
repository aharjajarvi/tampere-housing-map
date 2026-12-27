import { walking } from '../../src/config';
import { distanceMetres, type LonLat } from '../../src/geo';
import type { WalkProvider } from '../../src/routing/types';
import { scoredServices, type ScoreCell, type ScoredService } from '../../src/score/types';
import type { NearbyTarget, NearbyWalks } from '../../src/score/walks';
import type { Target } from '../score/convert';
import type { Patches } from '../score/nearby';
import { centreOf, inParallel } from './walks';

/** Requests sent at a time. The engine is on this computer. */
const AT_ONCE = 8;
/** The longest that `street_routing_max_direct_seconds` in `routing-engine/config.yml` allows. */
const MAX_SECONDS = 5400;
/** Nothing further away in a straight line can be walked to in that time. */
const REACH_M = MAX_SECONDS * walking.engineMaxMetresPerSec;
/**
 * Closer than this in a straight line, the estimate stays. The engine goes by the nearest street
 * even to what is next door, which would make the shortest walks the most wrong.
 */
const NEXT_DOOR_M = 100;
/** Places in a request; the engine takes no more than `onetomany_max_many`, 20,000. */
const MAX_PLACES = 15_000;
/** How far to look first, as a multiple of the straight line to the nearest, and at least. */
const FIRST_LOOK = 2.5;
const FIRST_LOOK_M = 500;
/** How much further to look when there is no way to any of those. */
const SECOND_LOOK = 4;

export interface NearbyTargets {
  readonly nature: Readonly<Record<'green' | 'forest' | 'lake', Patches>>;
  readonly services: Readonly<Record<ScoredService, readonly Target[]>>;
}

export interface Candidate {
  readonly position: LonLat;
  readonly name: string | null;
}

interface Search {
  readonly target: NearbyTarget;
  /** Metres in a straight line within which candidates are taken. */
  radius: number;
  best: { readonly metres: number; readonly name: string | null } | null;
  isDone: boolean;
}

/**
 * The shortest walk along streets from each hexagon to each kind of target. The nearest in a
 * straight line need not be it, so everything is tried that could be closer.
 */
export async function buildNearbyWalks(
  provider: WalkProvider,
  cells: readonly ScoreCell[],
  targets: NearbyTargets,
): Promise<Omit<NearbyWalks, 'madeFrom' | 'rides'>> {
  const order: readonly NearbyTarget[] = ['green', 'forest', 'lake', ...scoredServices];
  const rows: (readonly Search[])[] = [];

  await inParallel([...cells.entries()], AT_ONCE, async ([index, cell]) => {
    const origin = centreOf(cell.cell);
    const searches = order.map((target): Search => {
      const estimate = estimateOf(cell, target);
      const straight = (estimate ?? 0) / walking.detourFactor;
      return {
        target,
        radius: Math.min(REACH_M, Math.max(FIRST_LOOK_M, straight * FIRST_LOOK)),
        best: null,
        isDone: estimate === null || straight <= NEXT_DOOR_M || straight > REACH_M,
      };
    });
    rows[index] = searches;

    // A second look settles it: nothing beyond the best walk so far, in a straight line, can
    // be a shorter one. A third is needed only when the first found no way at all.
    for (let look = 1; look <= 3; look++) {
      const open = searches.filter(({ isDone }) => !isDone);
      if (open.length === 0) break;
      const found = open.map(({ target, radius }) => candidates(targets, target, origin, radius));
      const places = found.flat().map(({ position }) => position);
      const times: (number | null)[] = [];
      for (let from = 0; from < places.length; from += MAX_PLACES)
        times.push(
          ...(await provider.walkTimes({
            origin,
            places: places.slice(from, from + MAX_PLACES),
            maxSeconds: MAX_SECONDS,
          })),
        );
      let at = 0;
      for (const [i, search] of open.entries()) {
        for (const { name } of found[i] ?? []) {
          const seconds = times[at++] ?? null;
          if (seconds === null) continue;
          const metres = seconds * walking.engineMetresPerSec;
          if (metres < (search.best?.metres ?? Infinity)) search.best = { metres, name };
        }
        if (search.best) {
          search.isDone = search.best.metres <= search.radius;
          search.radius = search.best.metres;
        } else {
          search.isDone = look > 1 || search.radius >= REACH_M;
          search.radius = Math.min(REACH_M, search.radius * SECOND_LOOK);
        }
      }
    }
  });

  const names = nameIndex();
  const column = <T>(target: NearbyTarget, read: (best: Search['best']) => T) =>
    rows.map((searches) => read(searches[order.indexOf(target)]?.best ?? null));
  return {
    cells: cells.map(({ cell }) => cell),
    metres: Object.fromEntries(
      // To ten metres, like the estimates.
      order.map((target) => [
        target,
        column(target, (best) => best && Math.round(best.metres / 10) * 10),
      ]),
    ) as unknown as NearbyWalks['metres'],
    services: Object.fromEntries(
      scoredServices.map((type) => [
        type,
        column(type, (best) => names.indexOf(best?.name ?? null)),
      ]),
    ) as unknown as NearbyWalks['services'],
    names: names.all(),
  };
}

/** Numbers names, so that the files need to have each only once. */
export function nameIndex() {
  const names = new Map<string, number>();
  return {
    indexOf(name: string | null): number | null {
      if (name === null) return null;
      const index = names.get(name) ?? names.size;
      names.set(name, index);
      return index;
    },
    all: () => [...names.keys()],
  };
}

function estimateOf(cell: ScoreCell, target: NearbyTarget): number | null {
  switch (target) {
    case 'green':
      return cell.greenM;
    case 'forest':
      return cell.forestM;
    case 'lake':
      return cell.lakeM;
    default:
      return cell.services[target].metres;
  }
}

/** Where there is such a target within `radius` metres in a straight line. */
export function candidates(
  { nature, services }: NearbyTargets,
  target: NearbyTarget,
  origin: LonLat,
  radius: number,
): Candidate[] {
  switch (target) {
    case 'green':
    case 'forest':
    case 'lake':
      return nature[target]
        .edgesWithin(origin, radius)
        .map((position) => ({ position, name: null }));
    default:
      return services[target].filter(
        ({ position }) =>
          // Quicker, and enough for most of the thousands of points along tracks.
          Math.abs(position[1] - origin[1]) * 111_195 <= radius &&
          distanceMetres(origin, position) <= radius,
      );
  }
}
