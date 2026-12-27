import { cellToLatLng } from 'h3-js';
import { describe, expect, it, vi } from 'vitest';
import type { NearbyTargets } from '../pipeline/engine/nearby';
import { buildNearbyRides, type AskRides } from '../pipeline/engine/rides';
import type { Target } from '../pipeline/score/convert';
import type { Patches } from '../pipeline/score/nearby';
import { cellAt } from '../src/coverage/grid';
import type { LonLat } from '../src/geo';
import { scoredServices, type ScoreCell } from '../src/score/types';
import { withWalks } from '../src/score/walks';
import { servicesAt400 } from './helpers';

const cell = cellAt([23.761, 61.4981]);
const [lat, lon] = cellToLatLng(cell);
const north = (metres: number): LonLat => [lon, lat + metres / 111_195];
const none: Patches = { nearest: () => null, edgesWithin: () => [] };
const hall = (name: string, metres: number): Target => ({
  type: 'swimmingHall',
  name,
  position: north(metres),
});
const targets = (...halls: Target[]): NearbyTargets => ({
  nature: { green: none, forest: none, lake: none },
  services: {
    ...(Object.fromEntries(
      scoredServices.map((type) => [type, []]),
    ) as unknown as NearbyTargets['services']),
    swimmingHall: halls,
  },
});
const home: ScoreCell = {
  cell,
  postalCode: '33100',
  residentialShare: 1,
  greenM: 0,
  forestM: 0,
  lakeM: 0,
  services: servicesAt400(),
};

/** Seconds to each place by its distance to the north, from the middle of the hexagon or anywhere. */
const engine = (seconds: Record<number, number>, isCutOff = false) =>
  vi.fn<AskRides>(({ one, many, arriveBy }) =>
    Promise.resolve(
      many.map((each) => {
        const [origin, place] = arriveBy ? [each, one] : [one, each];
        if (isCutOff && Math.abs(origin[0] - lon) + Math.abs(origin[1] - lat) < 1e-9) return null;
        return seconds[Math.round((place[1] - lat) * 111_195)] ?? null;
      }),
    ),
  );

async function ridesTo(ask: AskRides, ...halls: Target[]) {
  const rides = await buildNearbyRides(ask, [home], targets(...halls));
  const walks = { madeFrom: '', cells: [cell], metres: {}, services: {}, names: [], rides };
  return withWalks([home], walks)[0]?.rides;
}

describe('buildNearbyRides', () => {
  it('takes the quickest place by each vehicle, not the nearest in a straight line', async () => {
    const ask = engine({ 1000: 800, 3000: 700 });
    const rides = await ridesTo(ask, hall('Across the lake', 1000), hall('This side', 3000));
    expect(rides?.bike.swimmingHall).toEqual({ seconds: 700, name: 'This side' });
    expect(rides?.car.swimmingHall).toEqual({ seconds: 700, name: 'This side' });
  });

  it('looks further along tracks when something there could be quicker', async () => {
    const points = Array.from({ length: 1001 }, (_, i) => ({
      type: 'jogging' as const,
      name: 'Slow road',
      position: north(2000 + i / 10),
    }));
    const far = { type: 'jogging' as const, name: 'Quick road', position: north(4000) };
    const ask = engine({ 2000: 1500, 4000: 1000 });
    const { services, nature } = targets();
    const jogging = [...points, far];
    const rides = await buildNearbyRides(ask, [home], {
      nature,
      services: { ...services, jogging },
    });
    expect(rides.bike.seconds.jogging).toEqual([1000]);
    expect(rides.allNames[rides.bike.names.jogging?.[0] ?? -1]).toBe('Quick road');
  });

  it('tells what is out of reach, and leaves drives to nature out', async () => {
    const rides = await ridesTo(engine({}), hall('Far', 1000));
    expect(rides?.bike.swimmingHall).toEqual({ seconds: null, name: null });
    expect(rides?.bike).toHaveProperty('forest');
    expect(rides?.car).not.toHaveProperty('forest');
  });

  it('tries other points of a hexagon whose middle is cut off', async () => {
    const rides = await ridesTo(engine({ 1000: 250 }, true), hall('Hall', 1000));
    expect(rides?.bike.swimmingHall).toEqual({ seconds: 250, name: 'Hall' });
  });

  it('is absent when the file has none', () => {
    const walks = { madeFrom: '', cells: [cell], metres: {}, services: {}, names: [] };
    expect(withWalks([home], walks)[0]).toEqual(home);
  });
});
