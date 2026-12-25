import { cellToLatLng, greatCircleDistance, gridDisk, latLngToCell, UNITS } from 'h3-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { coverage } from '../src/config';
import { computeTravelTimes, lookUp, toGeoJson, type TravelTimes } from '../src/coverage/compute';
import type { LonLat } from '../src/geo';
import { FixtureProvider } from '../src/routing/FixtureProvider';
import type { ReachedStop } from '../src/routing/types';

const keskustori: LonLat = [23.761, 61.4981];

function cellAt([lon, lat]: LonLat): string {
  return latLngToCell(lat, lon, coverage.h3Resolution);
}

function stop(position: LonLat, minutes: number, transfers = 0): ReachedStop {
  return { id: 's', name: '', position, durationSec: minutes * 60, transfers };
}

/** Straight-line metres from the origin to the centre of a cell. */
function metresFrom([lon, lat]: LonLat, cell: string): number {
  const [cellLat, cellLon] = cellToLatLng(cell);
  const x = (cellLon - lon) * Math.cos((lat * Math.PI) / 180);
  return Math.hypot(x, cellLat - lat) * 111_195;
}

describe('computeTravelTimes', () => {
  it('covers a full hour of walking without any stops', () => {
    const times = computeTravelTimes(keskustori, []);
    const farthest = Math.max(...[...times.keys()].map((cell) => metresFrom(keskustori, cell)));
    // 3600 s at 1.4 m/s with a detour factor of 1.3 is 3877 m.
    expect(farthest).toBeLessThanOrEqual(3880);
    expect(farthest).toBeGreaterThan(3600);
    // The disc's area divided by the average cell area gives the expected count.
    const discKm2 = Math.PI * 3.877 ** 2;
    expect(times.size).toBeGreaterThan((discKm2 / 0.105) * 0.85);
    for (const [cell, { seconds, transfers }] of times) {
      expect(seconds).toBeCloseTo((metresFrom(keskustori, cell) * 1.3) / 1.4, 3);
      expect(transfers).toBeNull();
    }
  });

  it('adds the walk from a stop, for at most 15 minutes', () => {
    const far: LonLat = [24.2, 61.6];
    const times = computeTravelTimes(keskustori, [stop(far, 20)]);
    expect(lookUp(times, far)?.seconds).toBeGreaterThanOrEqual(1200);
    const nearStop = [...times].filter(([cell]) => metresFrom(far, cell) < 5000);
    expect(nearStop.length).toBeGreaterThan(20);
    for (const [, { seconds }] of nearStop) expect(seconds).toBeLessThanOrEqual(35 * 60);
  });

  it('never exceeds the maximum, and ignores stops beyond it', () => {
    const far: LonLat = [24.2, 61.6];
    const late = computeTravelTimes(keskustori, [stop(far, 58)]);
    expect(Math.max(...[...late.values()].map((time) => time.seconds))).toBeLessThanOrEqual(
      coverage.maxTravelTimeSec,
    );
    expect(computeTravelTimes(keskustori, [stop(far, 61)]).has(cellAt(far))).toBe(false);
  });

  it('keeps the fastest way, with its transfers', () => {
    const near: LonLat = [23.79, 61.4981];
    const walk = lookUp(computeTravelTimes(keskustori, []), near);
    const slow = lookUp(computeTravelTimes(keskustori, [stop(near, 50, 0)]), near);
    const fast = computeTravelTimes(keskustori, [stop(near, 50, 0), stop(near, 5, 2)]);
    expect(slow).toEqual(walk);
    expect(lookUp(fast, near)?.seconds).toBeLessThan(walk?.seconds ?? 0);
    expect(lookUp(fast, near)?.transfers).toBe(2);
  });
});

describe('with the recorded response from Keskustori', () => {
  let stops: ReachedStop[];
  let times: TravelTimes;

  beforeAll(async () => {
    const query = { origin: keskustori, time: new Date(0), maxMinutes: 60 };
    stops = await new FixtureProvider().reachableStops(query);
    times = computeTravelTimes(keskustori, stops);
  });

  it('agrees with a plain search over all stops, for a sample of cells', () => {
    const walkSec = (from: LonLat, [lat, lon]: [number, number]) =>
      (greatCircleDistance([from[1], from[0]], [lat, lon], UNITS.m) * 1.3) / 1.4;
    // Every 40th cell in a wide disc, including ones that cannot be reached.
    const sample = gridDisk(cellAt(keskustori), 60).filter((_, index) => index % 40 === 0);
    let reached = 0;
    for (const cell of sample) {
      const centre = cellToLatLng(cell);
      const viaStops = stops
        .map((s) => ({ total: s.durationSec, walk: walkSec(s.position, centre) }))
        .filter(({ walk }) => walk <= 900)
        .map(({ total, walk }) => total + walk);
      const best = Math.min(walkSec(keskustori, centre), ...viaStops);
      const actual = times.get(cell)?.seconds;
      // The two distance formulas differ slightly, so skip cells right at the limit.
      if (Math.abs(best - 3600) < 10) continue;
      if (best > 3600) {
        expect(actual).toBeUndefined();
      } else {
        reached++;
        expect(Math.abs((actual ?? Infinity) - best)).toBeLessThan(10);
      }
    }
    expect(reached).toBeGreaterThan(50);
  });

  it('reaches every recorded stop about when the response says', () => {
    // From a stop to the centre of its cell is at most one edge, about 210 m.
    const slack = (230 * 1.3) / 1.4;
    for (const { position, durationSec } of stops) {
      if (durationSec + slack > 3600) continue;
      expect(lookUp(times, position)?.seconds).toBeLessThanOrEqual(durationSec + slack);
    }
  });

  it('gives believable times for known places', () => {
    const minutes = (place: LonLat) => (lookUp(times, place)?.seconds ?? Infinity) / 60;
    expect(minutes(keskustori)).toBeLessThan(5);
    expect(minutes([23.8505, 61.4505])).toBeGreaterThan(15); // Hervanta
    expect(minutes([23.8505, 61.4505])).toBeLessThan(40);
    expect(lookUp(times, [24.9414, 60.1719])).toBeNull(); // Helsinki
  });

  it('turns every cell into a polygon with whole seconds', () => {
    const { features } = toGeoJson(times);
    expect(features).toHaveLength(times.size);
    for (const { properties, geometry } of features) {
      expect(Number.isInteger(properties.seconds)).toBe(true);
      expect(properties.seconds).toBeLessThanOrEqual(3600);
      const ring = geometry.coordinates[0] ?? [];
      expect(ring[0]).toEqual(ring.at(-1));
    }
  });
});
