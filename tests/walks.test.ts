import { cellToChildren, cellToLatLng, gridDisk } from 'h3-js';
import { expect, it, vi } from 'vitest';
import { changedInputs } from '../pipeline/engine/state';
import { buildStopWalks } from '../pipeline/engine/walks';
import { computeTravelTimes } from '../src/coverage/compute';
import { cellAt } from '../src/coverage/grid';
import { stopKey, StreetWalks } from '../src/coverage/walks';
import type { LonLat } from '../src/geo';
import type { ReachedStop, WalkProvider, WalkQuery } from '../src/routing/types';

const centre: LonLat = [23.761, 61.4981];
const stopAt: LonLat = [23.9, 61.5];
const [near = '', beside = '', far = ''] = gridDisk(cellAt(stopAt), 1);
const stop: ReachedStop = {
  id: 's',
  name: '',
  position: stopAt,
  durationSec: 600,
  transfers: 1,
};

/** Every place takes a minute, unless told otherwise. */
function walker(answer: (place: LonLat, query: WalkQuery) => number | null = () => 60) {
  return vi.fn<WalkProvider['walkTimes']>((query) =>
    Promise.resolve(query.places.map((place) => answer(place, query))),
  );
}

const file = { cells: [near, beside], stops: { [stopKey(stopAt)]: [0, 100, 1, 700] } };

it('uses walks along streets where they are known, and only those', () => {
  const walks = new StreetWalks(file, { walkTimes: walker() });
  const found = computeTravelTimes(centre, [stop], 1250, {
    fromOrigin: [[near, 900]],
    fromStop: (position) => walks.fromStop(position),
  });
  // By the stop in 700 s; the other hexagon would take 1300 s, and the third has no way to it.
  expect([...found]).toEqual([[near, { seconds: 700, transfers: 1 }]]);
  expect(found.has(far)).toBe(false);
});

it('estimates walks from a stop that is new since they were worked out', () => {
  const walks = new StreetWalks({ cells: [], stops: {} }, { walkTimes: walker() });
  expect(walks.fromStop(stopAt)).toBeNull();
  const found = computeTravelTimes(centre, [stop], 3600, {
    fromOrigin: null,
    fromStop: (position) => walks.fromStop(position),
  });
  expect(found).toEqual(computeTravelTimes(centre, [stop], 3600));
});

it('asks for the walks from a place once, but again after a failure', async () => {
  const walkTimes = walker();
  walkTimes.mockRejectedValueOnce(new Error('off'));
  const walks = new StreetWalks(file, { walkTimes });
  await expect(walks.fromPlace(centre, 900)).rejects.toThrow('off');
  const [one, two] = await Promise.all([
    walks.fromPlace(centre, 900),
    walks.fromPlace(centre, 900),
  ]);
  expect(one).toBe(two);
  expect(one?.length).toBeGreaterThan(10);
  expect(walkTimes).toHaveBeenCalledTimes(2);
});

it('has no walks from a place that is away from all streets', async () => {
  const walks = new StreetWalks(file, { walkTimes: walker(() => null) });
  expect(await walks.fromPlace(centre, 900)).toBeNull();
});

it('works out walks from every stop, trying other points where the centre has no street', async () => {
  const position = (cell: string) => {
    const [lat, lon] = cellToLatLng(cell);
    return stopKey([lon, lat]);
  };
  const [, ...others] = cellToChildren(beside, 10);
  const known = new Map([[position(near), 50], ...others.map((c, i) => [position(c), i] as const)]);
  const walkTimes = walker((place) => known.get(stopKey(place)) ?? null);
  const built = await buildStopWalks({ walkTimes }, [stopAt, stopAt]);
  const walks = new StreetWalks(built, { walkTimes });
  // The middle one of 0 to 5.
  expect(new Map(walks.fromStop(stopAt))).toEqual(
    new Map([
      [near, 50],
      [beside, 3],
    ]),
  );
});

it('imports again when a timetable, the settings or the streets changed', () => {
  const now = { nysse: 'a', rail: 'b', streets: '1' };
  expect(changedInputs(now, now)).toEqual([]);
  expect(changedInputs({ ...now, nysse: 'c' }, now)).toEqual(['nysse']);
  expect(changedInputs(now, null)).toEqual(['nysse', 'rail', 'streets']);
});
