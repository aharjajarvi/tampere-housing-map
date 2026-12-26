import { cellToChildren, cellToLatLng, gridDisk } from 'h3-js';
import { expect, it, vi } from 'vitest';
import { changedInputs } from '../pipeline/engine/state';
import { buildStopWalks } from '../pipeline/engine/walks';
import { bothTimes, combineStates } from '../src/coverage/both';
import { computeTravelTimes, lookUp, type TravelTimes } from '../src/coverage/compute';
import { cellAt } from '../src/coverage/grid';
import { CoverageLoader, type CoverageState } from '../src/coverage/loader';
import { typicalTimes, windowStarts } from '../src/coverage/typical';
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

/** Minutes, with no transfers. */
const times = (minutes: Record<string, number>): TravelTimes =>
  new Map(Object.entries(minutes).map(([cell, m]) => [cell, { seconds: m * 60, transfers: 0 }]));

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

it('takes the middle time of a window, with places out of reach as the slowest', () => {
  const typical = typicalTimes([
    times({ a: 30, b: 10, c: 5 }),
    times({ a: 10, b: 12 }),
    times({ a: 20 }),
  ]);
  expect(typical).toEqual(times({ a: 20, b: 12 }));
});

it('looks at an hour of departures from the time, or of arrivals before it', () => {
  const eight = new Date('2027-01-12T06:00:00Z');
  const clock = (dates: Date[]) => dates.map((date) => date.toISOString().slice(11, 16));
  expect(clock(windowStarts(eight, false)).slice(0, 2)).toEqual(['06:00', '06:05']);
  expect(clock(windowStarts(eight, false)).at(-1)).toBe('07:00');
  expect(clock(windowStarts(eight, true)).at(-1)).toBe('05:00');
});

it('loads the typical time with one request per departure and one for walks', async () => {
  vi.useFakeTimers();
  try {
    let minutes = 0;
    const reachableStops = vi.fn(() => Promise.resolve([{ ...stop, durationSec: 60 * ++minutes }]));
    const walkTimes = walker(() => null);
    const walks = new StreetWalks(file, { walkTimes });
    const states: CoverageState[] = [];
    const loader = new CoverageLoader(
      { id: 'test', attribution: '', reachableStops },
      (state) => states.push(state),
      { walks },
    );
    const departure = { origin: centre, time: new Date('2027-01-12T06:00:00Z'), arriveBy: false };
    loader.load({ ...departure, isTypical: true });
    await vi.runAllTimersAsync();
    expect(reachableStops).toHaveBeenCalledTimes(13);
    expect(walkTimes).toHaveBeenCalledOnce();
    // The seventh of 1 to 13 minutes, and 100 s on foot.
    const state = states.at(-1);
    expect(state?.status === 'ready' && state.times.get(near)?.seconds).toBe(7 * 60 + 100);
    loader.load(departure);
    await vi.runAllTimersAsync();
    expect(reachableStops).toHaveBeenCalledTimes(14);
  } finally {
    vi.useRealTimers();
  }
});

it('keeps what is within reach of both places, by the longer time and more transfers', () => {
  const first: TravelTimes = new Map([
    [near, { seconds: 600, transfers: 2 }],
    [beside, { seconds: 300, transfers: null }],
    [far, { seconds: 60, transfers: 0 }],
  ]);
  const second: TravelTimes = new Map([
    [near, { seconds: 900, transfers: 0 }],
    [beside, { seconds: 200, transfers: null }],
  ]);
  const both = bothTimes(first, second);
  expect([...both.values()]).toEqual([
    { seconds: 900, transfers: 2 },
    { seconds: 300, transfers: null },
  ]);
  expect(lookUp(both, stopAt)?.seconds).toBe(900);
});

it('waits for both places, and reports the failure of either', () => {
  const ready: CoverageState = { status: 'ready', times: times({ [near]: 5 }) };
  expect(combineStates([ready])).toEqual(ready);
  expect(combineStates([ready, { status: 'loading' }]).status).toBe('loading');
  expect(combineStates([{ status: 'loading' }, { status: 'failed' }]).status).toBe('failed');
});

it('imports again when a timetable, the settings or the streets changed', () => {
  const now = { nysse: 'a', rail: 'b', streets: '1' };
  expect(changedInputs(now, now)).toEqual([]);
  expect(changedInputs({ ...now, nysse: 'c' }, now)).toEqual(['nysse']);
  expect(changedInputs(now, null)).toEqual(['nysse', 'rail', 'streets']);
});
