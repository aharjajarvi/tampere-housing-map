import { describe, expect, it } from 'vitest';
import { buildRail } from '../pipeline/rail/convert';
import { stopPopup } from '../src/transit/popup';

const feed: Record<string, string> = {
  'routes.txt': `route_id,route_short_name,route_long_name,route_type
m1,M,Toijala - Nokia,109
m2,M,Nokia - Tampere,109
ic,IC 165,Helsinki - Pori,102
a,A,Helsinki - Leppävaara,109
`,
  'trips.txt': `route_id,trip_id,shape_id
m1,t1,long
m1,t2,long
m2,t3,short
ic,t4,long
a,t5,far
`,
  // NOA_1 is a platform of NOA. KAU is passed without stopping.
  'stops.txt': `stop_id,stop_name,stop_lat,stop_lon,location_type,parent_station
NOA,Nokia,61.48,23.5,1,
NOA_1,Nokia,61.481,23.501,0,NOA
KAU,Kauniainen,61.49,23.6,1,
KAU_0,Kauniainen,61.49,23.6,0,KAU
TL,Toijala,61.0,23.8,1,
TL_0,Toijala,61.0,23.8,0,TL
SIU,Siuro,61.47,23.33,1,
SIU_0,Siuro,61.47,23.33,0,SIU
`,
  'stop_times.txt': `trip_id,stop_id,pickup_type,drop_off_type
t1,TL_0,0,1
t1,KAU_0,1,1
t1,NOA_1,1,0
t2,NOA_1,1,0
t3,NOA_1,0,1
t4,SIU_0,0,0
t5,TL_0,0,0
`,
  'shapes.txt': `shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence
long,61.0,23.8,0
long,61.2,23.7,1
long,61.48,23.5,2
short,61.48,23.5,0
short,61.5,23.7,1
far,60.1,24.9,0
far,60.2,24.8,1
`,
};

function read(name: string): string {
  const text = feed[name];
  if (text === undefined) throw new Error(`no ${name}`);
  return text;
}

const bounds = [23, 61.1, 25, 62] as const;

describe('buildRail', () => {
  it('joins routes by letter, names the line after most trips and cuts tracks', () => {
    const { features } = buildRail(read, bounds).lines;
    expect(features.map(({ properties }) => properties)).toEqual(
      Array(2).fill({
        routeId: 'rail-M',
        shortName: 'M',
        longName: 'Toijala - Nokia',
        mode: 'train',
        color: null,
      }),
    );
    expect(features[0]?.geometry.coordinates).toEqual([
      [23.7, 61.2],
      [23.5, 61.48],
    ]);
  });

  it('keeps only stations in the area where a local train stops', () => {
    const { features } = buildRail(read, bounds).stations;
    expect(features.map(({ properties }) => properties)).toEqual([
      {
        stopId: 'rail-NOA',
        code: 'NOA',
        name: 'Nokia',
        zone: null,
        modes: ['train'],
        lines: ['rail-M'],
      },
    ]);
    expect(features[0]?.geometry.coordinates).toEqual([23.5, 61.48]);
  });

  it('fails when no local train stops in the area', () => {
    expect(() => buildRail(read, [0, 0, 1, 1])).toThrow('no local trains');
  });
});

it('describes a station without a fare zone', () => {
  const station = { name: 'Nokia', code: 'NOA', zone: null };
  const text = stopPopup(
    station,
    [],
    () => undefined,
    () => undefined,
    () => undefined,
  ).textContent;
  expect(text).toContain('Train station');
  expect(text).not.toContain('zone');
});
