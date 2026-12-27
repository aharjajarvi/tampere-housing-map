import { afterEach, describe, expect, it, vi } from 'vitest';
import { services, transitStyle } from '../src/config';
import { createTripProvider } from '../src/routing/create';
import bus from '../src/routing/fixtures/plan-bus.json';
import walk from '../src/routing/fixtures/plan-walk.json';
import { MotisTripProvider, parseTrip } from '../src/routing/MotisTripProvider';
import { decodePolyline } from '../src/routing/polyline';
import { MotisStreetProvider, parseStreetRoute } from '../src/routing/MotisStreetProvider';
import type { StreetRoute, Trip, TripProvider } from '../src/routing/types';
import {
  askEngines,
  describeTrip,
  summarizeTrip,
  toLines,
  TripLoader,
  type TripRequest,
} from '../src/score/trips';

const query = {
  origin: [23.637, 61.508] as [number, number],
  destination: [23.761, 61.4981] as [number, number],
  arriveBy: new Date('2027-01-12T06:00:00Z'),
  maxMinutes: 120,
};
const work = { id: 'work', name: 'Work' };
const request = { ...work, by: 'transit', query, scoredSeconds: 32 * 60 } as const;
const drive: StreetRoute = { seconds: 746, metres: 9185, path: [query.origin, query.destination] };
const carRequest: TripRequest = { ...work, id: 'work-car', by: 'car', query };

describe('decodePolyline', () => {
  it('reads the example of the format', () => {
    expect(decodePolyline('_p~iF~ps|U_ulLnnqC_mqNvxq`@', 5)).toEqual([
      [-120.2, 38.5],
      [-120.95, 40.7],
      [-126.453, 43.252],
    ]);
  });

  it('refuses text that is cut short', () => {
    expect(() => decodePolyline('_p~iF~ps|U_', 5)).toThrow();
  });
});

describe('MotisTripProvider', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('asks for the last trip in time, latitude first', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json(bus));
    vi.stubGlobal('fetch', fetchMock);
    const provider = new MotisTripProvider({ baseUrl: 'http://motis.test/', attribution: '' });
    const trip = await provider.trip(query);
    const url = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(url.pathname).toBe('/api/v6/plan');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      fromPlace: '61.50800,23.63700',
      toPlace: '61.49810,23.76100',
      time: '2027-01-12T06:00:00.000Z',
      arriveBy: 'true',
      searchWindow: '0',
    });
    expect(trip?.legs.map(({ mode, line }) => [mode, line])).toEqual([
      ['walk', ''],
      ['bus', '8B'],
      ['walk', ''],
    ]);
    const [lon, lat] = trip?.legs[0]?.path[0] ?? [0, 0];
    expect(lon).toBeCloseTo(23.637, 3);
    expect(lat).toBeCloseTo(61.508, 3);
  });

  it('does not count a trip that leaves far too early', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(Response.json(bus)));
    const provider = new MotisTripProvider({ baseUrl: 'http://motis.test', attribution: '' });
    expect(await provider.trip({ ...query, maxMinutes: 31 })).not.toBeNull();
    expect(await provider.trip({ ...query, maxMinutes: 30 })).toBeNull();
  });

  it('is not made for the hosted service', () => {
    expect(createTripProvider(services.defaultRoutingBaseUrl)).toBeNull();
    expect(createTripProvider('http://localhost:8080')).not.toBeNull();
  });
});

describe('parseTrip', () => {
  it('takes a trip on foot only, and the one that leaves last', () => {
    expect(parseTrip(walk)?.legs.map(({ mode }) => mode)).toEqual(['walk']);
    const both = { itineraries: bus.itineraries, direct: walk.direct };
    expect(parseTrip(both)?.legs).toHaveLength(1);
  });

  it('tells no trip from an unexpected answer', () => {
    expect(parseTrip({ itineraries: [], direct: [] })).toBeNull();
    expect(() => parseTrip({ error: 'x' })).toThrow();
    expect(() => parseTrip({ itineraries: [{}], direct: [] })).toThrow();
  });
});

describe('describeTrip', () => {
  const trip = parseTrip(bus);

  it('lists the legs in Finnish time', () => {
    expect(describeTrip(request, { status: 'ready', trip })).toEqual({
      title: 'To Work: 07:29–08:00, 31 min, no transfers',
      legs: [
        { text: 'Walk 10 min', color: '#333' },
        {
          text: 'Bus 8B 07:39–07:58, Kohmankaari → Keskustori E',
          color: transitStyle.modeColors.bus,
        },
        { text: 'Walk 2 min', color: '#333' },
      ],
      remark: null,
    });
  });

  it('tells when the scored time is another, and when there is no trip', () => {
    const remark = (own: TripRequest) => describeTrip(own, { status: 'ready', trip }).remark;
    expect(remark({ ...request, scoredSeconds: 28 * 60 })).toBeNull();
    expect(remark({ ...request, scoredSeconds: 36 * 60 })).toBeNull();
    expect(remark({ ...request, scoredSeconds: 27 * 60 })).toContain('27 min');
    expect(describeTrip(request, { status: 'ready', trip: null }).remark).toContain(
      'No trip was found',
    );
    expect(describeTrip(request, { status: 'failed' }).legs).toEqual([]);
  });

  it('tells how far it is by bike', () => {
    const byBike = { ...carRequest, by: 'bike' } as const;
    const { title, legs } = describeTrip(byBike, { status: 'ready', trip: drive });
    expect(title).toBe('To Work by bike');
    expect(legs[0]?.text).toBe('Ride 13 min, 9.2 km');
  });

  it('tells how far it is by car', () => {
    const { title, legs } = describeTrip(carRequest, { status: 'ready', trip: drive });
    expect(title).toBe('To Work by car');
    expect(legs.map(({ text }) => text)).toEqual(['Drive 13 min without traffic, 9.2 km']);
    expect(describeTrip(carRequest, { status: 'ready', trip: null }).remark).toContain('No route');
  });

  it('sums up the rides for the hover box', () => {
    const [start, ride, end] = trip?.legs ?? [];
    if (!trip || !start || !ride || !end) throw new Error('The recorded trip has changed');
    const summary = (legs: Trip['legs']) =>
      summarizeTrip({ status: 'ready', trip: { ...trip, legs } });
    expect(summary(trip.legs)).toBe('no transfers: Bus 8B');
    expect(summary([start, ride, end, { ...ride, mode: 'tram', line: '1' }])).toBe(
      '1 transfer: Bus 8B, Tram 1',
    );
    expect(summary([start])).toBe('on foot');
    expect(summarizeTrip({ status: 'loading' })).toBeNull();
    expect(summarizeTrip({ status: 'ready', trip: drive })).toBeNull();
  });
});

describe('TripLoader', () => {
  const other = { ...request, query: { ...query, origin: [23.8, 61.5] as [number, number] } };
  const trip: Trip = { start: query.arriveBy, end: query.arriveBy, legs: [] };

  function loader(answer: TripProvider['trip']) {
    const ask = vi.fn(answer);
    const onChange = vi.fn();
    return {
      ask,
      onChange,
      loader: new TripLoader(askEngines({ attribution: '', trip: ask }, null), new Map(), onChange),
    };
  }

  it('asks once for each trip, and cancels those of the place before', async () => {
    const { ask, loader: trips } = loader(() => Promise.resolve(trip));
    trips.show([request]);
    trips.show([{ ...request, name: 'Office' }]);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(trips.trips[0]?.request.name).toBe('Office');
    trips.show([other]);
    expect(ask.mock.calls[0]?.[1]?.aborted).toBe(true);
    await vi.waitFor(() => expect(trips.trips[0]?.state.status).toBe('ready'));
    // Known by now.
    trips.show([]);
    trips.show([other]);
    expect(trips.trips[0]?.state).toEqual({ status: 'ready', trip });
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it('asks for drives too, and keeps them apart from trips', async () => {
    const route = vi.fn(() => Promise.resolve(drive));
    const car = { attribution: '', times: () => Promise.resolve([]), route };
    const ride: StreetRoute = { ...drive, seconds: 1800 };
    const bike = { ...car, route: vi.fn(() => Promise.resolve(ride)) };
    const transit = { attribution: '', trip: () => Promise.resolve(trip) };
    const trips = new TripLoader(askEngines(transit, { car, bike }), new Map(), () => undefined);
    trips.show([request, carRequest, { ...carRequest, id: 'work-bike', by: 'bike' }]);
    await vi.waitFor(() =>
      expect(trips.trips.map(({ state }) => state)).toEqual([
        { status: 'ready', trip },
        { status: 'ready', trip: drive },
        { status: 'ready', trip: ride },
      ]),
    );
    expect(route).toHaveBeenCalledTimes(1);
  });

  it('tells a failure, and asks again only when told to', async () => {
    const { ask, loader: trips } = loader(() => Promise.reject(new Error('off')));
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    trips.show([request]);
    await vi.waitFor(() => expect(trips.trips[0]?.state.status).toBe('failed'));
    trips.show([request]);
    expect(ask).toHaveBeenCalledTimes(1);
    ask.mockResolvedValue(null);
    trips.retry();
    await vi.waitFor(() => expect(trips.trips[0]?.state).toEqual({ status: 'ready', trip: null }));
  });
});

describe('toLines', () => {
  it('draws the preview on top, and lets the selected trips step back meanwhile', () => {
    const state = { status: 'ready', trip: parseTrip(bus) } as const;
    const byCar = { request: carRequest, state: { status: 'ready', trip: drive } } as const;
    const selected = [{ request, state }, byCar];
    const { features } = toLines(selected, [{ request, state }]);
    expect(features.map(({ properties: { kind, isFaded } }) => [kind, isFaded])).toEqual([
      ...['walk', 'ride', 'walk', 'car'].map((kind) => [kind, true]),
      ...['walk', 'ride', 'walk'].map((kind) => [kind, false]),
    ]);
    // Nothing to step back for yet.
    const loading = { request, state: { status: 'loading' } } as const;
    expect(toLines(selected, [loading]).features.some((f) => f.properties.isFaded)).toBe(false);
    expect(toLines([loading]).features).toEqual([]);
  });
});

describe('car routes', () => {
  afterEach(() => vi.unstubAllGlobals());

  const answer = {
    itineraries: [],
    direct: [
      {
        legs: [
          {
            mode: 'CAR',
            duration: 746,
            distance: 9185,
            legGeometry: { points: '_p~iF~ps|U_ulLnnqC', precision: 5 },
          },
        ],
      },
    ],
  };

  it('asks for a drive only', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json(answer));
    vi.stubGlobal('fetch', fetchMock);
    const provider = new MotisStreetProvider({
      baseUrl: 'http://motis.test/',
      attribution: '',
      vehicle: 'car',
    });
    expect(await provider.route({ ...query, maxMinutes: 90 })).toEqual({
      seconds: 746,
      metres: 9185,
      path: [
        [-120.2, 38.5],
        [-120.95, 40.7],
      ],
    });
    const { pathname, searchParams } = new URL(String(fetchMock.mock.calls[0]?.[0]));
    expect(pathname).toBe('/api/v6/plan');
    expect(Object.fromEntries(searchParams)).toMatchObject({
      fromPlace: '61.50800,23.63700',
      directModes: 'CAR',
      transitModes: '',
      maxDirectTime: '5400',
    });
  });

  it('tells no route from an unexpected answer', () => {
    expect(parseStreetRoute({ direct: [] }, 'CAR')).toBeNull();
    expect(() => parseStreetRoute(null, 'CAR')).toThrow();
    expect(() => parseStreetRoute({ direct: [{ legs: [{ mode: 'WALK' }] }] }, 'CAR')).toThrow();
  });
});
