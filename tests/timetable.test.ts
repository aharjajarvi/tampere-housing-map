import { describe, expect, it, vi } from 'vitest';
import { buildRailTimetables } from '../pipeline/rail/convert';
import { buildTimetables, writeTimetables } from '../pipeline/transit/timetables';
import {
  clock,
  compareWithUsual,
  coveredDates,
  departuresOn,
  describeService,
  nextUsualWeekday,
} from '../src/transit/timetable';
import { createTimetableDialog } from '../src/transit/timetableDialog';
import type {
  LineProperties,
  StopCollection,
  StopProperties,
  StopTimetable,
} from '../src/transit/types';

// Friday 8 January 2027 to Monday 11 January.
const feed: Record<string, string> = {
  'trips.txt': `route_id,service_id,trip_id,trip_headsign
r1,fri,t1,Hervanta
r1,fri,t2,Hervanta
r2,sat,t3,Pirkkala
r9,sat,t4,Elsewhere
`,
  'stop_times.txt': `trip_id,departure_time,stop_id,pickup_type
t1,08:05:59,A,0
t1,08:20:00,B,1
t2,24:10:00,A,0
t3,09:00:00,A,0
t4,10:00:00,A,0
`,
  'calendar.txt': `service_id,monday,tuesday,wednesday,thursday,friday,saturday,sunday,start_date,end_date
fri,0,0,0,0,1,0,0,20270101,20270110
sat,1,0,0,0,0,1,0,20270109,20270111
`,
  'calendar_dates.txt': `service_id,date,exception_type
fri,20270101,2
`,
};
const read = (name: string): string => {
  const text = feed[name];
  if (text === undefined) throw new Error(`no ${name}`);
  return text;
};
const names = { line: (id: string) => (id === 'r9' ? null : id), stop: (id: string) => id };

describe('buildTimetables', () => {
  const timetables = buildTimetables(read, names);
  const stop = timetables.get('A');
  if (!stop) throw new Error('no timetable');

  it('lists departures by day, without the lines left out', () => {
    expect(coveredDates(stop)).toEqual({ min: '2027-01-08', max: '2027-01-11' });
    // Seconds are dropped: 08:05:59 is 485 minutes.
    expect(departuresOn(stop, '2027-01-08')).toEqual([
      { line: 'r1', headsign: 'Hervanta', minutes: [485] },
    ]);
    expect(departuresOn(stop, '2027-01-10')).toEqual([]);
    expect(departuresOn(stop, '2027-02-01')).toEqual([]);
  });

  it('has an empty timetable where trips only end', () => {
    const end = timetables.get('B');
    expect(end?.patterns).toEqual([[]]);
    expect(end?.days).toHaveLength(4);
  });

  it('moves departures after midnight to their own date', () => {
    expect(departuresOn(stop, '2027-01-09')).toEqual([
      { line: 'r1', headsign: 'Hervanta', minutes: [10] },
      { line: 'r2', headsign: 'Pirkkala', minutes: [540] },
    ]);
  });

  it('refuses a stop id that is not a plain file name', async () => {
    await expect(writeTimetables(new Map([['../x', stop]]))).rejects.toThrow('Unusable stop id');
  });
});

it('joins the platforms of a station, for local trains only', () => {
  const rail: Record<string, string> = {
    ...feed,
    'routes.txt': 'route_id,route_short_name,route_type\nr1,M,109\nr2,IC,102\n',
    'stops.txt': 'stop_id,parent_station\nLPÄ,\nA,LPÄ\nB,LPÄ\n',
  };
  const stations = {
    type: 'FeatureCollection',
    features: [{ properties: { stopId: 'rail-LPÄ' } }],
  } as unknown as StopCollection;
  const timetables = buildRailTimetables((name) => rail[name] ?? '', stations);
  const station = timetables.get('rail-LPÄ');
  expect(station && departuresOn(station, '2027-01-08')).toEqual([
    { line: 'rail-M', headsign: 'Hervanta', minutes: [485] },
  ]);
});

describe('describeService', () => {
  it('gives intervals by part of the day, and the longest gap', () => {
    const everyTen = Array.from({ length: 18 }, (_, index) => 6 * 60 + index * 10);
    const service = describeService([5, ...everyTen, 600, 23 * 60 + 30]);
    expect(service).toMatchObject({ count: 21, first: 5, last: 1410 });
    expect(service?.frequencies).toEqual([
      { kind: 'interval', minutes: 10 },
      { kind: 'count', count: 1 },
      { kind: 'none' },
      { kind: 'none' },
      { kind: 'count', count: 2 },
    ]);
    // From 10:00 to the end of the daytime at 22:00.
    expect(service?.longestGap).toBe(720);
  });

  it('gives nothing without departures', () => {
    expect(describeService([])).toBeNull();
  });

  it('writes clock times', () => {
    expect([5, 485, 1439].map(clock)).toEqual(['00:05', '08:05', '23:59']);
  });
});

/** Four weeks from Monday 4 January 2027. The first runs on a holiday timetable. */
const month: StopTimetable = {
  from: '2027-01-04',
  days: Array.from({ length: 28 }, (_, day) => (day % 7 > 4 ? 2 : day < 7 ? 1 : 0)),
  patterns: [
    [
      { line: 'r1', headsign: 'Hervanta', minutes: [360, 420, 480, 540] },
      { line: 'r2', headsign: 'Pirkkala', minutes: [375] },
    ],
    [{ line: 'r1', headsign: 'Hervanta', minutes: [360, 480] }],
    [],
  ],
};
const range = { min: '2027-01-04', max: '2027-01-31' };

it('tells an unusual day, and starts on a usual weekday', () => {
  expect(compareWithUsual(month, '2027-01-05')).toEqual({
    count: 2,
    usualCount: 5,
    isUsual: false,
  });
  expect(compareWithUsual(month, '2027-01-12').isUsual).toBe(true);
  expect(nextUsualWeekday(month, range, '2027-01-04')).toBe('2027-01-11');
});

describe('the timetable dialog', () => {
  const line = (routeId: string, shortName: string): [string, LineProperties] => [
    routeId,
    { routeId, shortName, longName: '', mode: 'bus', color: null },
  ];
  const lines = new Map([line('r1', '1'), line('r2', '2')]);
  const stop: StopProperties = {
    stopId: 'A',
    code: '0001',
    name: 'Koski',
    zone: 'A',
    modes: ['bus'],
    lines: ['r1', 'r2'],
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  async function open(load = vi.fn(() => Promise.resolve(month))) {
    const dialog = createTimetableDialog(lines, '2027-01-04', load);
    document.body.replaceChildren(dialog.element);
    dialog.open(stop);
    await settle();
    const { element } = dialog;
    const hour = (index: number) =>
      element.querySelectorAll<HTMLTableRowElement>('.timetable-hours tbody tr')[index]?.innerText;
    return { dialog, element, hour };
  }

  it('shows the full day by hour, and how often lines run', async () => {
    const { element, hour } = await open();
    expect(element.querySelector('input')?.value).toBe('2027-01-11');
    expect(element.textContent).toContain('Monday');
    expect(element.querySelectorAll('.timetable-hours tbody tr')).toHaveLength(24);
    expect(hour(6)?.replace(/\s/g, '')).toBe('062001152');
    expect(element.querySelectorAll('.timetable-summary tbody tr')).toHaveLength(2);
    expect(element.textContent).not.toContain('Not a usual');
  });

  it('leaves out a line that is switched off', async () => {
    const { element, hour } = await open();
    element.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[1]?.click();
    expect(hour(6)?.replace(/\s/g, '')).toBe('061001');
    element.querySelectorAll<HTMLInputElement>('input[type=checkbox]')[0]?.click();
    expect(element.textContent).toContain('Choose at least one line');
  });

  it('goes to other days, within the timetable, and warns of unusual ones', async () => {
    const { element } = await open();
    const [, back, forward] = element.querySelectorAll('button');
    back?.click();
    expect(element.textContent).toContain('No departures on this day');
    const date = element.querySelector('input');
    if (!date) throw new Error('no date');
    date.value = '2027-01-05';
    date.dispatchEvent(new Event('input'));
    expect(element.textContent).toContain('Not a usual Tuesday: 2 departures, most often 5.');
    date.value = '2027-02-05';
    date.dispatchEvent(new Event('input'));
    expect(element.textContent).toContain('Choose a date from 4 Jan 2027 to 31 Jan 2027');
    date.value = '2027-01-31';
    date.dispatchEvent(new Event('input'));
    expect(forward?.disabled).toBe(true);
  });

  it('says so when the file is missing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { element } = await open(vi.fn(() => Promise.reject(new Error('404'))));
    expect(element.textContent).toContain('could not be loaded');
  });
});
