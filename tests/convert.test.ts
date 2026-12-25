import { describe, expect, it } from 'vitest';
import { buildLines, buildMeta, buildStops } from '../pipeline/transit/convert';

const feed: Record<string, string> = {
  'routes.txt': `route_id,route_short_name,route_long_name,route_type,route_color
"r10","10","Ten","3","1a4a8f"
"r2","2","Two","3",""
"r1","1","Tram","0","da2128"
`,
  'trips.txt': `route_id,service_id,trip_id,direction_id,shape_id
r10,wk,t1,0,s1
r10,wk,t2,0,s1
r10,wk,t3,1,s2
r2,wk,t4,0,s1
r1,sat,t5,0,s2
`,
  // Points out of order on purpose.
  'shapes.txt': `shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence
s1,61.5,23.7,10
s1,61.4,23.6,2
s2,61.1,23.1,1
s2,61.2000049,23.2,2
`,
  'stops.txt': `stop_id,stop_code,stop_name,stop_lat,stop_lon,zone_id
0001,0001,Keskustori,61.4975,23.7615,A
0002,0002,Unused,61.5,23.8,B
`,
  'stop_times.txt': `trip_id,stop_id
t1,0001
t2,0001
t4,0001
t5,0001
`,
  // wk runs Monday 4 to Friday 8 January 2027; "old" has no trips.
  'calendar.txt': `service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date
wk,1,1,1,1,1,0,0,20270102,20270110
old,1,1,1,1,1,1,1,20200101,20300101
`,
  'calendar_dates.txt': `service_id,date,exception_type
wk,20270104,2
sat,20270109,1
`,
};

function read(name: string): string {
  const text = feed[name];
  if (text === undefined) throw new Error(`no ${name}`);
  return text;
}

describe('buildLines', () => {
  it('makes one feature per line, direction and shape, in line-number order', () => {
    const { features } = buildLines(read);
    expect(features.map((f) => f.properties.shortName)).toEqual(['1', '2', '10', '10']);
    expect(features[0]?.properties).toEqual({
      routeId: 'r1',
      shortName: '1',
      longName: 'Tram',
      mode: 'tram',
      color: '#da2128',
    });
    expect(features[1]?.properties.color).toBeNull();
  });

  it('orders points by sequence, as [lon, lat]', () => {
    const { features } = buildLines(read);
    expect(features[1]?.geometry.coordinates).toEqual([
      [23.6, 61.4],
      [23.7, 61.5],
    ]);
    expect(features[0]?.geometry.coordinates[1]).toEqual([23.2, 61.2]);
  });

  it('fails when a shape is missing', () => {
    const broken = (name: string) =>
      name === 'shapes.txt' ? 'shape_id,shape_pt_lat,shape_pt_lon,shape_pt_sequence\n' : read(name);
    expect(() => buildLines(broken)).toThrow(/shape "s1" is missing/);
  });
});

describe('buildStops', () => {
  it('lists the lines and modes of each stop, and keeps unused stops', () => {
    const { features } = buildStops(read);
    expect(features.map((f) => f.properties)).toEqual([
      {
        stopId: '0001',
        code: '0001',
        name: 'Keskustori',
        zone: 'A',
        modes: ['bus', 'tram'],
        lines: ['r1', 'r2', 'r10'],
      },
      { stopId: '0002', code: '0002', name: 'Unused', zone: 'B', modes: [], lines: [] },
    ]);
    expect(features[0]?.geometry.coordinates).toEqual([23.7615, 61.4975]);
  });
});

describe('buildMeta', () => {
  it('takes validity from dates with service, honouring exceptions', () => {
    expect(buildMeta(read, null)).toEqual({
      validFrom: '2027-01-05',
      validTo: '2027-01-09',
      feedTimestamp: null,
    });
  });
});
