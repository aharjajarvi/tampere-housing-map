import { cellToChildren } from 'h3-js';
import { coverage } from '../../src/config';
import { distanceMetres, type LonLat } from '../../src/geo';
import { vehicles, type Vehicle } from '../../src/routing/types';
import { scoredServices, type ScoreCell } from '../../src/score/types';
import { ridesTo, type NearbyRides, type NearbyTarget } from '../../src/score/walks';
import type { Target } from '../score/convert';
import { candidates, nameIndex, type NearbyTargets } from './nearby';
import { centreOf, inParallel } from './walks';

/** Requests sent at a time. The engine is on this computer. */
const AT_ONCE = 8;
/** Places in a request; the engine takes no more than `onetomany_max_many`, 20,000. */
const MAX_PLACES = 15_000;
/**
 * The longest that the engine allows. It compares the limit with a cost of its own, not with the
 * time: a way over a restricted road can take ten minutes and cost over an hour. So a lower limit
 * hides ways that are much quicker than it.
 */
const MAX_SECONDS = 5400;
/**
 * The first look for tracks and nature. By car the full limit takes twice as long, and of a track,
 * unlike of a shop, there is always another point near one that is hidden.
 */
const FIRST_SECONDS: Readonly<Record<Vehicle, number>> = { bike: MAX_SECONDS, car: 3000 };
/** How far that first look goes, in metres in a straight line. */
const FIRST_LOOK_M: Readonly<Record<Vehicle, number>> = { bike: 3_000, car: 25_000 };
/** Nobody gets further in a straight line in that time; the engine cycles at 4.2 m/s. */
const MAX_METRES_PER_SEC: Readonly<Record<Vehicle, number>> = { bike: 4.4, car: 30 };
/**
 * A request takes about as long whatever is asked in it. Of what there are fewer places than this,
 * each is asked about once, for all hexagons; of the rest, each hexagon asks for those around it.
 */
const FEW = 1_000;

export interface RideQuery {
  readonly vehicle: Vehicle;
  readonly one: LonLat;
  readonly many: readonly LonLat[];
  readonly maxSeconds: number;
  /** From the many to the one. */
  readonly arriveBy: boolean;
}

/** Seconds for each of the many, in order. Null when there is no way within the limit, or no street nearby. */
export type AskRides = (query: RideQuery) => Promise<(number | null)[]>;

interface Found {
  readonly seconds: number;
  readonly name: string | null;
}

/** The quickest to each kind of target, in the order of `ridesTo`. */
type Row = (Found | null)[];

/**
 * The quickest way by bike and by car from each hexagon to each kind of target. Everything that
 * could be quicker than what is found is tried.
 */
export async function buildNearbyRides(
  ask: AskRides,
  cells: readonly ScoreCell[],
  targets: NearbyTargets,
): Promise<NearbyRides> {
  const names = nameIndex();
  const rides = {} as Record<Vehicle, NearbyRides['bike']>;
  for (const vehicle of vehicles) {
    const order = ridesTo[vehicle];
    const rows = await quickestFrom(
      ask,
      vehicle,
      cells.map(({ cell }) => centreOf(cell)),
      targets,
    );
    // The middle of a hexagon can be by a private or cut-off road: others in it are tried.
    const cutOff = [...cells.entries()].filter(([index]) => rows[index]?.every((found) => !found));
    const parts = cutOff.map(([, { cell }]) => cellToChildren(cell, coverage.h3Resolution + 1));
    const known = await quickestFrom(ask, vehicle, parts.flat().map(centreOf), targets);
    let start = 0;
    for (const [at, [index]] of cutOff.entries()) {
      const end = start + (parts[at]?.length ?? 0);
      rows[index] = middleOf(known.slice(start, end));
      start = end;
    }

    const column = <T>(target: NearbyTarget, read: (found: Found | null) => T) =>
      rows.map((row) => read(row[order.indexOf(target)] ?? null));
    rides[vehicle] = {
      seconds: Object.fromEntries(
        order.map((target) => [
          target,
          column(target, (found) => found && Math.round(found.seconds)),
        ]),
      ),
      names: Object.fromEntries(
        order.map((target) => [
          target,
          column(target, (found) => names.indexOf(found?.name ?? null)),
        ]),
      ),
    };
  }
  return { ...rides, allNames: names.all() };
}

async function quickestFrom(
  ask: AskRides,
  vehicle: Vehicle,
  origins: readonly LonLat[],
  targets: NearbyTargets,
): Promise<Row[]> {
  const order = ridesTo[vehicle];
  const rows = origins.map((): Row => order.map(() => null));
  if (origins.length === 0) return rows;
  const reach = MAX_SECONDS * MAX_METRES_PER_SEC[vehicle];
  const improve = (
    row: Row | undefined,
    index: number,
    seconds: number | null,
    name: string | null,
  ) => {
    if (row && seconds !== null && seconds < (row[index]?.seconds ?? Infinity))
      row[index] = { seconds, name };
  };

  const all = order.flatMap((target, index) =>
    (fewOf(targets, target) ?? []).map((place) => ({ ...place, index })),
  );
  const areAskedFrom = all.length < origins.length;
  const places = areAskedFrom ? all : [];
  await inParallel(places, AT_ONCE, async ({ index, name, position }) => {
    const near = [...origins.entries()].filter(([, at]) => distanceMetres(at, position) <= reach);
    for (let from = 0; from < near.length; from += MAX_PLACES) {
      const part = near.slice(from, from + MAX_PLACES);
      const many = part.map(([, at]) => at);
      const query = { vehicle, one: position, many, maxSeconds: MAX_SECONDS, arriveBy: true };
      const times = await ask(query);
      for (const [at, [origin]] of part.entries())
        improve(rows[origin], index, times[at] ?? null, name);
    }
  });

  const rest = [...order.entries()].filter(
    ([, target]) => !areAskedFrom || !fewOf(targets, target),
  );
  await inParallel([...origins.entries()], AT_ONCE, async ([at, origin]) => {
    const row = rows[at];
    // A shop has no other point that is as good, so those need the full limit.
    let maxSeconds = areAskedFrom ? FIRST_SECONDS[vehicle] : MAX_SECONDS;
    let open = rest.map(([index, target]) => ({
      index,
      target,
      from: -1,
      to: FIRST_LOOK_M[vehicle],
    }));
    while (open.length > 0) {
      const tried = open.flatMap(({ index, target, from, to }) =>
        candidates(targets, target, origin, to)
          .filter(({ position }) => distanceMetres(origin, position) > from)
          .map((place) => ({ ...place, index })),
      );
      for (let from = 0; from < tried.length; from += MAX_PLACES) {
        const part = tried.slice(from, from + MAX_PLACES);
        const many = part.map(({ position }) => position);
        const times = await ask({ vehicle, one: origin, many, maxSeconds, arriveBy: false });
        for (const [i, { index, name }] of part.entries())
          improve(row, index, times[i] ?? null, name);
      }
      // Something further away can still be quicker than the best so far. With nothing found
      // yet, all is looked for again three times as far.
      open = open.flatMap(({ to: looked, ...search }) => {
        const found = row?.[search.index];
        const to = Math.min(
          reach,
          found ? found.seconds * MAX_METRES_PER_SEC[vehicle] : looked * 3,
        );
        return to <= looked ? [] : [{ ...search, from: found ? looked : -1, to }];
      });
      maxSeconds = MAX_SECONDS;
    }
  });
  return rows;
}

/** All places of a service, when there are few; null for tracks and nature. */
function fewOf({ services }: NearbyTargets, target: NearbyTarget): readonly Target[] | null {
  const service = scoredServices.find((each) => each === target);
  return service !== undefined && services[service].length <= FEW ? services[service] : null;
}

/** Of several points in a hexagon, for each target. */
function middleOf(rows: readonly Row[]): Row {
  return (rows[0] ?? []).map((_, index) => {
    const known = rows.flatMap((row) => row[index] ?? []).sort((a, b) => a.seconds - b.seconds);
    return known[Math.floor(known.length / 2)] ?? null;
  });
}
