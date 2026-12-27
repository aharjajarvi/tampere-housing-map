import type { Place } from '../src/score/view';
import { cellToLatLng, gridDisk, latLngToCell } from 'h3-js';
import { describe, expect, it, vi } from 'vitest';
import { buildScoreCells, type Target } from '../pipeline/score/convert';
import { scoredServices } from '../src/score/types';
import { sportTypes } from '../src/sports/types';
import { findPatches } from '../pipeline/score/nearby';
import { parseGroceries } from '../pipeline/services/shops';
import { readTiff, type Raster } from '../pipeline/tiff';
import { score as config } from '../src/config';
import type { PriceData } from '../src/prices';
import type { PostalAreaCollection, PriceTable } from '../src/prices/types';
import type {
  StreetTimesQuery,
  StreetProvider,
  ReachedStop,
  RoutingProvider,
} from '../src/routing/types';
import type { PlaceSearch } from '../src/routing/placeSearch';
import { describeServer } from '../src/routing/create';
import { bestAreas } from '../src/score/best';
import { scoreCard } from '../src/score/card';
import { carMinutes, DestinationStreetTimes, requestStreetTimes } from '../src/score/streetTimes';
import { arrivalOffsets, bestTrips, DestinationTimes } from '../src/score/destinations';
import { nearbyCriterion } from '../src/score/nearby';
import { createScorePanel } from '../src/score/panel';
import { averagePrice, priceLookup, startingLimits, typesFor } from '../src/score/price';
import { listSources } from '../src/score/sources';
import { pointsFor, scorePlace, type CriterionSettings } from '../src/score/scoring';
import {
  defaultAvailability,
  defaultBike,
  defaultCar,
  defaultNearby,
  defaultPrice,
  defaultTransit,
  newDestination,
  parseSettings,
  type NearbyCriterion,
  type NearbyWay,
  type Amenity,
  type ScoreSettings,
} from '../src/score/settings';
import { servicesAt400 } from './helpers';

function criterion(
  ideal: number,
  unacceptable: number,
  weight: number,
  more: Partial<CriterionSettings> = {},
): CriterionSettings {
  return { enabled: true, ruleOut: false, ideal, unacceptable, weight, ...more };
}

describe('pointsFor', () => {
  it('falls evenly from ideal to unacceptable, and stops at 100 and 0', () => {
    const limits = { ideal: 15, unacceptable: 45 };
    expect([0, 15, 24, 30, 45, 60, Infinity].map((v) => Math.round(pointsFor(v, limits)))).toEqual([
      100, 100, 70, 50, 0, 0, 0,
    ]);
  });
});

describe('criteria where more is better', () => {
  const sales = (value: number, ruleOut = false) => ({
    id: 'sales',
    settings: criterion(20, 4, 1, { ruleOut }),
    value,
  });

  it('give points that rise with the value', () => {
    expect([0, 4, 12, 20, 50].map((v) => pointsFor(v, { ideal: 20, unacceptable: 4 }))).toEqual([
      0, 0, 50, 100, 100,
    ]);
  });

  it('rule out only what is below the limit', () => {
    expect(scorePlace([sales(3.9, true)])?.status).toBe('ruled-out');
    expect(scorePlace([sales(4, true)])?.status).toBe('scored');
    expect(scorePlace([sales(99, true)])?.status).toBe('scored');
  });
});

describe('scorePlace', () => {
  const bus = { id: 'bus', settings: criterion(15, 45, 3), value: 24 };
  const lake = { id: 'lake', settings: criterion(300, 1500, 2), value: 600 };
  const price = { id: 'price', settings: criterion(2000, 4000, 2), value: 3400 };

  it('gives the weighted average of the example in the spec', () => {
    const result = scorePlace([bus, lake, price]);
    expect(result?.status === 'scored' && result.score).toBeCloseTo(60);
    expect(result?.parts.map(({ points }) => Math.round(points ?? -1))).toEqual([70, 75, 30]);
  });

  it('ignores criteria that are off, also when their value is missing', () => {
    const off = { ...lake, settings: criterion(300, 1500, 2, { enabled: false }), value: null };
    expect(scorePlace([bus, off])).toMatchObject({ status: 'scored', parts: [{ id: 'bus' }] });
    expect(scorePlace([off])).toBeNull();
  });

  it('does not score a place that lacks a value', () => {
    const result = scorePlace([bus, { ...price, value: null }]);
    expect(result).toMatchObject({ status: 'incomplete', parts: [{}, { points: null }] });
  });

  it('rules out only beyond the limit, and even when another value is missing', () => {
    const strict = { ...bus, settings: criterion(15, 45, 3, { ruleOut: true }) };
    expect(scorePlace([{ ...strict, value: 45 }])?.status).toBe('scored');
    expect(scorePlace([{ ...strict, value: 46 }])?.status).toBe('ruled-out');
    expect(
      scorePlace([
        { ...strict, value: Infinity },
        { ...price, value: null },
      ])?.status,
    ).toBe('ruled-out');
  });
});

describe('bestAreas', () => {
  it('takes each postal area once, by its best place', () => {
    const at = (cell: string, postalCode: string, score: number) => ({ cell, postalCode, score });
    const places = [at('a', '1', 80), at('b', '1', 90), at('c', '2', 70), at('d', '3', 70)];
    expect(bestAreas(places, 2).map(({ cell }) => cell)).toEqual(['b', 'c']);
    expect(bestAreas(places, 10).map(({ cell }) => cell)).toEqual(['b', 'c', 'd']);
  });
});

function table(periods: string[], areas: Record<string, (number | null)[]>): PriceTable {
  return {
    updated: '',
    periods,
    areas: Object.fromEntries(
      Object.entries(areas).map(([code, price]) => [
        code,
        { flat2: { price, count: price.map(() => 10) } },
      ]),
    ),
  };
}

describe('prices for the score', () => {
  const sale = table(['2021', '2022', '2023', '2024', '2025'], {
    a: [1000, 1000, 1000, 1000, 1000],
    b: [null, null, 2000, null, null],
    c: [null, 9000, null, null, null],
    d: [null, null, null, null, 3020],
  });

  it('averages the last three years, each sale counting once', () => {
    const series = { price: [9000, 9000, 1000, null, 2000], count: [5, 5, 30, 4, 10] };
    expect(averagePrice(sale, series)).toEqual({ price: 1250, count: 40 });
    expect(averagePrice(sale, sale.areas.b?.flat2)?.price).toBe(2000);
    expect(averagePrice(sale, sale.areas.c?.flat2)).toBeNull();
    expect(averagePrice(sale, undefined)).toBeNull();
  });

  it('adds up sales, but averages tenancies over quarters', () => {
    const series = { price: [10, 10, 10, 10], count: [500, 90, 100, 110] };
    const periods = ['2020Q4', '2024Q4', '2025Q1', '2025Q2'];
    const both = { updated: '', periods, areas: { a: { flat2: series } } };
    const data = {
      areas: { type: 'FeatureCollection', features: [] },
      sale: both,
      rent: { archived: both },
      municipalSale: { updated: '', periods, areas: {} },
    } as unknown as PriceData;
    expect(priceLookup('sale', 'flat2', data)('a')?.count).toBe(300);
    expect(priceLookup('rent', 'flat2', data)('a')?.count).toBe(100);
  });

  it('estimates from other types first, then the municipality, then the region', () => {
    const area = (postalCode: string, municipality: string) => ({
      type: 'Feature' as const,
      properties: { postalCode, name: '', municipality },
      geometry: { type: 'Polygon' as const, coordinates: [] },
    });
    const one = (price: number) => ({ price: [price], count: [10] });
    const data: PriceData = {
      areas: {
        type: 'FeatureCollection',
        features: [area('a', 'X'), area('b', 'X'), area('c', 'X'), area('d', 'Y'), area('e', 'Z')],
      },
      sale: {
        updated: '',
        periods: ['2025'],
        areas: {
          a: { flat1: one(3000), flat2: one(2000) },
          // Withheld, but the number of sales is given.
          b: { flat1: one(1500), flat2: { price: [null], count: [4] } },
          c: {},
        },
      },
      municipalSale: {
        updated: '',
        periods: ['2025'],
        // Flats of X are at the level of area a; Y has a price for terraced houses only.
        areas: { X: { flats: one(2000), terraced: one(4000) }, Y: { terraced: one(1000) } },
      },
      rent: {} as PriceData['rent'],
    };
    const priceAt = priceLookup('sale', 'flat2', data);
    expect(priceAt('a')).toEqual({ price: 2000, basis: 'area', count: 10 });
    expect(priceAt('b')).toEqual({ price: 1000, basis: 'types', count: 4 });
    expect(priceAt('c')).toMatchObject({ price: 2000, basis: 'municipality', count: null });
    expect(priceAt('d')).toMatchObject({ price: 500, basis: 'municipality' });
    expect(priceAt('e')).toMatchObject({ price: 2000, basis: 'region' });
  });

  it('starts with limits between the cheapest and dearest areas, without old prices', () => {
    const data = { sale } as PriceData;
    expect(startingLimits('sale', 'flat2', data)).toEqual({ ideal: 1200, unacceptable: 2800 });
  });
});

describe('score settings', () => {
  const settings: ScoreSettings = {
    date: null,
    destinations: [
      {
        id: '1',
        name: 'Work',
        position: [23.7, 61.5],
        time: '08:00',
        transit: defaultTransit(),
        bike: defaultBike(),
        car: { ...defaultCar(), enabled: true },
      },
    ],
    nearby: defaultNearby(),
    availability: defaultAvailability('sale'),
    price: defaultPrice({ ideal: 2000, unacceptable: 4000 }),
  };
  /** As they come back from storage. */
  const reload = (saved: unknown) => parseSettings(JSON.parse(JSON.stringify(saved))) ?? {};

  it('come back as they were saved', () => {
    expect(reload(settings)).toEqual(settings);
    expect(parseSettings(null)).toBeNull();
  });

  it('leave out a second destination with the same id', () => {
    const [work] = settings.destinations;
    expect(reload({ ...settings, destinations: [work, work] }).destinations).toEqual([work]);
  });

  it('start nearby criteria afresh when missing or damaged, and keep the others', () => {
    const lake = criterion(100, 900, 5);
    const saved = { ...settings, nearby: { lake, green: { ...lake, weight: 99 } } };
    const loaded = reload(saved);
    expect(loaded.nearby).toEqual({
      ...defaultNearby(),
      // Saved before there were other ways than walking.
      lake: { ...defaultNearby().lake, ...lake },
    });
    // Services that came later must not change the scores of saved settings.
    expect(loaded.nearby?.school.enabled).toBe(false);
  });

  it('lower the starting weight of green areas when saved before the forest rule', () => {
    const load = (weight: number, more = {}) => {
      const nearby = { green: { ...defaultNearby().green, weight }, ...more };
      return reload({ ...settings, nearby }).nearby;
    };
    expect(load(2)?.green.weight).toBe(1);
    expect(load(5)?.green.weight).toBe(5);
    expect(load(2, { forest: defaultNearby().forest })?.green.weight).toBe(2);
  });

  it('gain car and bike settings when saved before there were any', () => {
    const [work] = settings.destinations;
    const old = { ...settings, destinations: [{ ...work, bike: undefined, car: undefined }] };
    const loaded = reload(old);
    expect(loaded.destinations).toEqual([{ ...work, car: defaultCar() }]);
  });

  it('keep the choice to go on without a destination, and leave out places over new limits', () => {
    expect(parseSettings({})).not.toHaveProperty('isWithoutDestination');
    expect(parseSettings({ isWithoutDestination: true })?.isWithoutDestination).toBe(true);
    const { transit, car } = newDestination('Work', [23.7, 61.5]);
    expect([transit.ruleOut, car.ruleOut]).toEqual([true, true]);
    // Those saved earlier keep theirs.
    expect(defaultTransit().ruleOut).toBe(false);
  });

  it('estimate prices when saved before that was a choice', () => {
    const old = { ...settings, price: { ...settings.price, estimate: undefined } };
    const loaded = reload(old);
    expect(loaded.price?.estimate).toBe(true);
  });

  it('accept travel limits up to 90 minutes', () => {
    const [work] = settings.destinations;
    const withLimit = (unacceptable: number) => {
      const limits = { ...defaultTransit(), unacceptable };
      const saved = { ...settings, destinations: [{ ...work, transit: limits }] };
      return reload(saved).destinations;
    };
    expect(withLimit(90)).toHaveLength(1);
    expect(withLimit(91)).toEqual([]);
  });

  it('keep availability, or start it for the saved kind of home', () => {
    const load = (change: object) => reload({ ...settings, ...change }).availability;
    const own = criterion(50, 10, 4);
    expect(load({ availability: own })).toEqual(own);
    // The wrong way round.
    expect(load({ availability: criterion(10, 50, 4) })).toEqual(defaultAvailability('sale'));
    const rent = { ...settings.price, kind: 'rent' };
    expect(load({ price: rent, availability: undefined })).toEqual(defaultAvailability('rent'));
  });

  it('keep a chosen date, but not a damaged one', () => {
    const load = (date: unknown) => reload({ ...settings, date }).date;
    expect(load('2027-01-12')).toBe('2027-01-12');
    for (const damaged of ['2027-13-40', 'soon', 5, undefined]) expect(load(damaged)).toBeNull();
  });

  it('leave out damaged parts', () => {
    const [work] = settings.destinations;
    const damaged = {
      destinations: [
        { ...work, time: '25:00' },
        { ...work, position: [23.7] },
        { ...work, transit: { ...defaultTransit(), ideal: 50 } },
        work,
      ],
      price: { ...settings.price, kind: 'rent', type: 'terraced' },
    };
    expect(reload(damaged)).toEqual({
      date: null,
      destinations: [work],
      nearby: defaultNearby(),
      availability: defaultAvailability('sale'),
    });
  });
});

describe('DestinationTimes', () => {
  const step = 15;
  const arrivals = 5;

  it('looks through the hour before the chosen time', () => {
    expect(arrivalOffsets(step)).toEqual([0, 15, 30, 45, 60]);
    expect(arrivalOffsets(9).at(-1)).toBe(54);
  });

  it('takes the shortest trip, or a later one that is hardly longer', () => {
    const at = (minutes: Record<string, number>) =>
      new Map(
        Object.entries(minutes).map(([cell, m]) => [cell, { seconds: m * 60, transfers: 0 }]),
      );
    const results = [
      at({ train: 39, tram: 22, walk: 10 }),
      at({ train: 24, tram: 20, walk: 10 }),
      at({ train: 60, tram: 21, walk: 10, early: 50 }),
    ];
    const trips = [...bestTrips(results, [0, 15, 30])].map(([cell, trip]) => [
      cell,
      trip.seconds / 60,
      trip.waitMinutes,
    ]);
    expect(trips).toEqual([
      ['tram', 22, 0],
      ['walk', 10, 0],
      ['train', 24, 15],
      ['early', 50, 30],
    ]);
  });

  it('asks again only for arrivals that failed', async () => {
    vi.useFakeTimers();
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const reachableStops = vi
        .fn<() => Promise<ReachedStop[]>>()
        .mockRejectedValueOnce(new Error('off'))
        .mockResolvedValue([]);
      const provider: RoutingProvider = { id: 'test', attribution: '', reachableStops };
      const times = new DestinationTimes(provider, step, () => undefined);
      times.update(
        [
          {
            id: '1',
            name: 'Work',
            position: [23.7, 61.5],
            time: '08:00',
            transit: defaultTransit(),
            bike: defaultBike(),
            car: defaultCar(),
          },
        ],
        '2026-12-28',
      );
      await vi.advanceTimersByTimeAsync(1000);
      expect(times.status('1')).toBe('failed');
      expect(times.times('1')).toBeNull();
      times.retry('1');
      expect(times.status('1')).toBe('loading');
      await vi.advanceTimersByTimeAsync(1000);
      expect(times.status('1')).toBe('ready');
      expect(times.times('1')?.size).toBeGreaterThan(0);
      expect(reachableStops).toHaveBeenCalledTimes(arrivals + 1);
    } finally {
      error.mockRestore();
      vi.useRealTimers();
    }
  });

  it('sends its requests once per place and time, not for weights or names', async () => {
    vi.useFakeTimers();
    try {
      const reachableStops = vi.fn<() => Promise<ReachedStop[]>>().mockResolvedValue([]);
      const provider: RoutingProvider = { id: 'test', attribution: '', reachableStops };
      const times = new DestinationTimes(provider, step, () => undefined);
      const work = {
        id: '1',
        name: 'Work',
        position: [23.7, 61.5] as [number, number],
        time: '08:00',
        transit: defaultTransit(),
        bike: defaultBike(),
        car: defaultCar(),
      };
      times.update([work], '2026-12-28');
      expect(times.status('1')).toBe('loading');
      await vi.advanceTimersByTimeAsync(1000);
      expect(times.times('1')?.size).toBeGreaterThan(0);

      times.update(
        [{ ...work, name: 'Office', transit: { ...work.transit, weight: 5 } }],
        '2026-12-28',
      );
      await vi.advanceTimersByTimeAsync(1000);
      expect(reachableStops).toHaveBeenCalledTimes(arrivals);
      for (const time of ['05:00', '05:30', '06:00'])
        expect(reachableStops).toHaveBeenCalledWith(
          expect.objectContaining({ arriveBy: true, time: new Date(`2026-12-28T${time}:00Z`) }),
          expect.anything(),
        );

      times.update([{ ...work, time: '09:00' }], '2026-12-28');
      await vi.advanceTimersByTimeAsync(1000);
      expect(reachableStops).toHaveBeenCalledTimes(2 * arrivals);

      times.update([{ ...work, time: '09:00' }], '2027-01-12');
      await vi.advanceTimersByTimeAsync(1000);
      expect(reachableStops).toHaveBeenCalledTimes(3 * arrivals);
      expect(reachableStops).toHaveBeenCalledWith(
        expect.objectContaining({ time: new Date('2027-01-12T07:00:00Z') }),
        expect.anything(),
      );

      // Back to a day whose times are known, as when switching profiles.
      times.update([{ ...work, id: '2' }], '2026-12-28');
      expect(times.status('2')).toBe('ready');
      expect(times.times('2')?.size).toBeGreaterThan(0);
      await vi.advanceTimersByTimeAsync(1000);
      expect(reachableStops).toHaveBeenCalledTimes(3 * arrivals);

      times.update([], '2026-12-28');
      expect(times.times('1')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('car times', () => {
  const middle = latLngToCell(61.5, 23.7, 9);
  const cells = gridDisk(middle, 4);
  const asCell = ([lon, lat]: readonly [number, number]) => latLngToCell(lat, lon, 9);
  const engine = (time: (query: StreetTimesQuery, index: number) => number | null) => {
    const carTimes = vi.fn<StreetProvider['times']>((query) =>
      Promise.resolve(query.origins.map((_, index) => time(query, index))),
    );
    return { attribution: '', times: carTimes, route: () => Promise.resolve(null) };
  };
  const request = (provider: StreetProvider) =>
    requestStreetTimes(provider, cells, [23.7, 61.5], new AbortController().signal);

  it('adds traffic to the drive and parking to the end, in whole minutes', () => {
    const allowances = { trafficPercent: 20, parkingMinutes: 3 };
    // 20 minutes and 20 % are exactly 24, which must not round up to 25.
    expect(carMinutes(1200, allowances)).toBe(27);
    expect(carMinutes(1201, allowances)).toBe(28);
    expect(carMinutes(1200, { trafficPercent: 0, parkingMinutes: 0 })).toBe(20);
  });

  it('looks for a road elsewhere in a hexagon whose neighbours have one', async () => {
    const provider = engine(({ origins }, index) => {
      const isRetry = origins.length < cells.length;
      if (isRetry) return index < 4 ? null : 100 * index;
      const cell = origins[index] && asCell(origins[index]);
      return cell === middle ? null : 600;
    });
    const times = await request(provider);
    expect(provider.times).toHaveBeenCalledTimes(2);
    expect(provider.times.mock.calls[1]?.[0].origins).toHaveLength(7);
    // The middle one of 400, 500 and 600.
    expect(times?.get(middle)).toBe(500);
  });

  it('tells a missing road from a drive that is too long', async () => {
    const noRoad = engine(({ origins }, index) =>
      origins.length < cells.length || (origins[index] && asCell(origins[index])) === middle
        ? null
        : 600,
    );
    expect((await request(noRoad))?.get(middle)).toBeNull();
    // Everything around it takes nearly the whole limit.
    const far = engine(({ origins }, index) =>
      (origins[index] && asCell(origins[index])) === middle ? null : 5350,
    );
    expect((await request(far))?.get(middle)).toBe(Infinity);
    expect(far.times).toHaveBeenCalledTimes(1);
  });

  it('has no times when the destination is off the roads', async () => {
    expect(await request(engine(() => null))).toBeNull();
  });

  it('sends requests only for new places, and again after a failure', async () => {
    const provider = engine(() => 600);
    const update = () => times.update([work]);
    const times = new DestinationStreetTimes('car', provider, cells, () => update());
    let work = {
      id: '1',
      name: 'Work',
      position: [23.7, 61.5] as [number, number],
      time: '08:00',
      transit: defaultTransit(),
      bike: defaultBike(),
      car: defaultCar(),
    };
    update();
    expect(provider.times).not.toHaveBeenCalled();

    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    provider.times.mockRejectedValueOnce(new Error('off'));
    work = { ...work, car: { ...work.car, enabled: true } };
    update();
    expect(times.status('1')).toBe('loading');
    await vi.waitFor(() => expect(times.status('1')).toBe('failed'));
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
    expect(provider.times).toHaveBeenCalledTimes(1);

    times.retry('1');
    await vi.waitFor(() => expect(times.status('1')).toBe('ready'));
    work = { ...work, time: '09:00', car: { ...work.car, trafficPercent: 50 } };
    update();
    expect(provider.times).toHaveBeenCalledTimes(2);

    work = { ...work, position: [23.71, 61.5] };
    update();
    expect(times.times('1')).toBeNull();
    await vi.waitFor(() => expect(times.status('1')).toBe('ready'));
    expect(provider.times).toHaveBeenCalledTimes(3);
  });
});

describe('createScorePanel', () => {
  function open(settings: ScoreSettings, hasStreetTimes = true, search: PlaceSearch | null = null) {
    const container = document.createElement('div');
    const dates = { min: '2026-12-25', max: '2027-04-11' };
    const handlers = {
      onClose: vi.fn(),
      onReset: vi.fn(),
      onAddDestination: vi.fn(),
      onPickDestination: vi.fn(),
      onWithoutDestination: vi.fn(),
      onOnlyTampere: vi.fn(),
      onDate: vi.fn(),
      onRemove: vi.fn(),
      onDestination: vi.fn(),
      onTravel: vi.fn(),
      onTransit: vi.fn(),
      onBike: vi.fn(),
      onCar: vi.fn(),
      onNearby: vi.fn(),
      onSwitch: vi.fn(),
      onAvailability: vi.fn(),
      onPrice: vi.fn(),
      onPriceChoice: vi.fn(),
      onRetryAll: vi.fn(),
      onSheet: vi.fn(),
      onArea: vi.fn(),
      onDeselect: vi.fn(),
      onRetryTrips: vi.fn(),
    };
    const panel = createScorePanel(container, handlers, {
      dates,
      hasStreetTimes,
      hasRides: hasStreetTimes,
      isAlongStreets: false,
      search,
    });
    panel.showSettings(settings, '2026-12-28', typesFor);
    return { container, handlers, panel };
  }
  const settings: ScoreSettings = {
    date: null,
    destinations: [],
    nearby: defaultNearby(),
    availability: defaultAvailability('sale'),
    price: defaultPrice({ ideal: 2000, unacceptable: 4000 }),
  };

  function type(input: Element | undefined, value: string): void {
    (input as HTMLInputElement).value = value;
    input?.dispatchEvent(new Event('input'));
  }

  const titles = (container: HTMLElement) =>
    [...container.querySelectorAll('.criterion .card-name > span')].map((name) => name.textContent);
  const offered = (container: HTMLElement) =>
    [...container.querySelectorAll('.add-criterion optgroup')].map((group) => [
      group.getAttribute('label'),
      ...[...group.querySelectorAll('option')].map(({ value }) => value),
    ]);

  it('lists the criteria in use, and offers the others by kind', () => {
    const lake = { ...settings.nearby.lake, enabled: false };
    const { container } = open({ ...settings, nearby: { ...settings.nearby, lake } });
    expect(titles(container)).toEqual([
      'Green area',
      'Forest',
      'Grocery shop',
      'Price',
      'Availability',
    ]);
    expect(offered(container)).toEqual([
      ['Nature', 'lake'],
      ['Services', 'school', 'daycare', 'health', 'pharmacy'],
      ['Sports', ...sportTypes],
    ]);
  });

  it('adds a criterion with its card open, and removes one', () => {
    const { container, handlers, panel } = open(settings);
    document.body.replaceChildren(container);
    handlers.onSwitch.mockImplementation((id: Amenity, enabled: boolean) => {
      const nearby = { ...settings.nearby, [id]: { ...settings.nearby[id], enabled } };
      panel.showSettings({ ...settings, nearby }, '2026-12-28', typesFor);
    });
    panel.showCriteria();
    const choice = container.querySelector<HTMLSelectElement>('.add-criterion');
    if (!choice) throw new Error('no choice');
    choice.value = 'daycare';
    choice.dispatchEvent(new Event('change'));
    expect(handlers.onSwitch).toHaveBeenLastCalledWith('daycare', true);
    const added = document.activeElement?.closest<HTMLElement>('.criterion');
    expect(added?.textContent).toContain('Outside Tampere many daycares are missing');
    expect(added?.querySelector<HTMLElement>('.card-body')?.hidden).toBe(false);
    expect(choice.value).toBe('');

    added?.querySelector<HTMLElement>('[aria-label^="Remove"]')?.click();
    expect(handlers.onSwitch).toHaveBeenLastCalledWith('daycare', false);
    expect(document.activeElement).toBe(choice);
    expect(titles(container)).not.toContain('Daycare');
  });

  it('keeps a field of the selected home, and what is typed in it, when details change', () => {
    const { container, panel } = open(settings);
    document.body.replaceChildren(container);
    const controls = document.createElement('textarea');
    const details = {
      key: 'a',
      title: 'Tie 1',
      facts: 'old',
      scored: null,
      criteria: [],
      controls,
    };
    panel.showSelected(details);
    expect(panel.view).toBe('details');
    controls.focus();
    controls.value = 'half a not';
    panel.showSelected({ ...details, facts: 'new' });
    expect(document.activeElement).toBe(controls);
    expect(controls.value).toBe('half a not');
    expect(container.querySelector('.details')?.textContent).toContain('new');
    expect(container.querySelector('.details')?.textContent).not.toContain('old');
    panel.showSelected({ key: 'b', title: 'Elsewhere', facts: '', scored: null, criteria: [] });
    expect(controls.isConnected).toBe(false);
  });

  it('shows one view at a time, and goes back to the row that was open', () => {
    const { container, panel, handlers } = open(settings);
    document.body.replaceChildren(container);
    const row = { cell: 'x', name: '33720 Hervanta', facts: '', score: 70, color: undefined };
    const areas = { rows: [row], isOnlyTampere: true, message: null, hint: null };
    panel.showAreas(areas);
    container.querySelector<HTMLElement>('[data-key=x]')?.click();
    expect(handlers.onArea).toHaveBeenCalledWith('x');
    panel.showSelected({ key: 'x', title: 'Hervanta', facts: '', scored: null, criteria: [] });
    const open_ = () =>
      [...container.querySelectorAll<HTMLElement>('.score-view')].filter(({ hidden }) => !hidden);
    expect(open_()).toHaveLength(1);
    expect(document.activeElement?.textContent).toBe('Hervanta');
    // Scores change meanwhile.
    panel.showAreas(areas);
    panel.showSelected(null);
    expect((document.activeElement as HTMLElement).dataset.key).toBe('x');
    expect(open_()).toHaveLength(1);
  });

  it('asks for a first destination in place of the areas, but not of the homes', () => {
    const { container, panel, handlers } = open(settings);
    panel.showQuestion(true);
    const isShown = (part: string) =>
      !container.querySelector<HTMLElement>(`#score-part-${part}`)?.hidden;
    expect(container.querySelector<HTMLElement>('.hero')?.hidden).toBe(false);
    expect([isShown('homes'), isShown('areas')]).toEqual([false, false]);
    panel.showHomeCount(2);
    expect([isShown('homes'), isShown('areas')]).toEqual([true, false]);
    container.querySelector<HTMLElement>('.hero > .link')?.click();
    expect(handlers.onWithoutDestination).toHaveBeenCalled();
    panel.showQuestion(false);
    expect([isShown('homes'), isShown('areas')]).toEqual([false, true]);
  });

  it('searches from the third letter, once per pause, and leaves the choice to the user', async () => {
    vi.useFakeTimers();
    const place = { name: 'Koe 1', detail: 'Tampere', position: [23.7, 61.5] as [number, number] };
    const suggest = vi.fn<PlaceSearch['suggest']>(() => Promise.resolve([place]));
    const { container, handlers } = open(settings, true, { suggest });
    const input = container.querySelector<HTMLInputElement>('.hero input') ?? undefined;
    type(input, 'Ko');
    await vi.advanceTimersByTimeAsync(400);
    expect(suggest).not.toHaveBeenCalled();
    type(input, 'Koe');
    await vi.advanceTimersByTimeAsync(200);
    type(input, 'Koe 1');
    await vi.advanceTimersByTimeAsync(400);
    expect(suggest).toHaveBeenCalledExactlyOnceWith('Koe 1', expect.anything());
    expect(handlers.onAddDestination).not.toHaveBeenCalled();
    container.querySelector<HTMLElement>('.hits button')?.click();
    expect(handlers.onAddDestination).toHaveBeenCalledWith('Koe 1', place.position);
    vi.useRealTimers();
  });

  it('offers only the map without an engine of one’s own', () => {
    const { container, handlers } = open(settings);
    expect(container.querySelector('input[type=search]')).toBeNull();
    container.querySelector<HTMLElement>('.destination-search button')?.click();
    expect(handlers.onPickDestination).toHaveBeenCalled();
  });

  it('passes on valid limits only, and says what is wrong with others', () => {
    const { container, handlers } = open(settings);
    const [row, availability] = [...container.querySelectorAll('.criterion')].slice(-2);
    const [ideal] = row?.querySelectorAll('.limits input') ?? [];
    const problem = row?.querySelector('.warning') as HTMLElement;
    const inWords = () => row?.querySelector('.card-name small')?.textContent;
    expect(inWords()).toBe('Best within 2,000 €/m²');
    type(ideal, '5000');
    expect(handlers.onPrice).not.toHaveBeenCalled();
    expect(problem.hidden).toBe(false);
    type(ideal, '2500');
    expect(handlers.onPrice).toHaveBeenCalledWith({ ideal: 2500, unacceptable: 4000 });
    expect(problem.hidden).toBe(true);
    expect(inWords()).toBe('Best within 2,500 €/m²');
    const ruleOut = row?.querySelector<HTMLInputElement>('[data-key=rule-out-price]');
    if (ruleOut) ruleOut.checked = true;
    ruleOut?.dispatchEvent(new Event('input'));
    expect(handlers.onPrice).toHaveBeenLastCalledWith({ ruleOut: true });
    expect(inWords()).toBe('At most 4,000 €/m²');
    // For availability, more is better.
    const [most, least] = availability?.querySelectorAll('.limits input') ?? [];
    type(least, '30');
    expect(handlers.onAvailability).not.toHaveBeenCalled();
    type(most, '40');
    expect(handlers.onAvailability).toHaveBeenCalledWith({ ideal: 40, unacceptable: 30 });
  });

  it('passes on dates within the timetable only, and names the weekday', () => {
    const { container, handlers } = open({ ...settings, destinations: [work] });
    const date = container.querySelector<HTMLInputElement>('.timetable-date input');
    expect(date?.value).toBe('2026-12-28');
    expect(container.textContent).toContain('Monday');
    type(date ?? undefined, '2027-04-12');
    expect(handlers.onDate).not.toHaveBeenCalled();
    expect(date?.getAttribute('aria-invalid')).toBe('true');
    type(date ?? undefined, '2027-01-12');
    expect(handlers.onDate).toHaveBeenCalledExactlyOnceWith('2027-01-12');
    expect(container.textContent).toContain('Tuesday');
  });

  it('stops offering destinations at the maximum', () => {
    const destinations = Array.from({ length: config.maxDestinations }, (_, i) => ({
      id: String(i),
      name: `Place ${i}`,
      position: [23.7, 61.5] as [number, number],
      time: '08:00',
      transit: defaultTransit(),
      bike: defaultBike(),
      car: defaultCar(),
    }));
    const { container } = open({ ...settings, destinations });
    const add = [...container.querySelectorAll('button')].find(
      ({ textContent }) => textContent === 'Add destination',
    );
    expect(add?.hidden).toBe(true);
    expect(titles(container).slice(0, 4)).toEqual(destinations.map(({ name }) => name));
  });

  const work = {
    id: '1',
    name: 'Work',
    position: [23.7, 61.5] as [number, number],
    time: '08:00',
    transit: defaultTransit(),
    bike: defaultBike(),
    car: { ...defaultCar(), enabled: true },
  };

  it('passes on whole allowances within range only', () => {
    const { container, handlers } = open({ ...settings, destinations: [work] });
    const [traffic, parking] = container.querySelectorAll('.allowances input');
    type(traffic, '-5');
    type(parking, '2.5');
    expect(handlers.onCar).not.toHaveBeenCalled();
    expect(traffic?.getAttribute('aria-invalid')).toBe('true');
    type(traffic, '35');
    expect(handlers.onCar).toHaveBeenCalledWith('1', { trafficPercent: 35 });
  });

  it('shows only the settings of the chosen way to travel', () => {
    const { container, handlers, panel } = open({ ...settings, destinations: [work] });
    const card = () => container.querySelector('[data-id="1"]');
    /** How many ways have settings, and whether there is a time and a slider beside the name. */
    const shown = () => [
      card()?.querySelectorAll('.travel-way').length,
      !card()?.querySelector<HTMLElement>('.arrive-by')?.hidden,
      card()?.querySelector(':scope > .card-line .weight') !== null,
    ];
    expect(chosen(card())).toEqual(['Public transport', 'Car']);
    expect(shown()).toEqual([2, true, false]);
    let now = work;
    handlers.onTravel.mockImplementation((_, by: Record<'transit' | 'bike' | 'car', boolean>) => {
      now = {
        ...now,
        transit: { ...now.transit, enabled: by.transit },
        bike: { ...now.bike, enabled: by.bike },
        car: { ...now.car, enabled: by.car },
      };
      panel.showSettings({ ...settings, destinations: [now] }, '2026-12-28', typesFor);
    });
    toggleWay(card(), 'Bike');
    expect(handlers.onTravel).toHaveBeenLastCalledWith('1', {
      transit: true,
      bike: true,
      car: true,
    });
    expect(shown()).toEqual([3, true, false]);
    toggleWay(card(), 'Public transport');
    toggleWay(card(), 'Car');
    expect(chosen(card())).toEqual(['Bike']);
    expect(shown()).toEqual([1, false, true]);
    type(card()?.querySelector('.limits input') ?? undefined, '20');
    expect(handlers.onBike).toHaveBeenCalledWith('1', { ideal: 20, unacceptable: 40 });
    toggleWay(card(), 'Bike');
    expect(shown()).toEqual([0, false, false]);
  });

  it('does not offer bike and car without an engine, also when they were in use', () => {
    const { container } = open({ ...settings, destinations: [work] }, false);
    const card = container.querySelector('[data-id="1"]');
    expect(chosen(card)).toEqual(['Public transport']);
    expect([...ways(card)].map(({ disabled }) => disabled)).toEqual([false, true, true]);
    expect(card?.textContent).toContain('Bike, Car needs your own routing engine');
    const lake = container.querySelector('[data-id="lake"]');
    expect([...ways(lake)].map(({ disabled }) => disabled)).toEqual([true, true]);
  });

  it('scores by minutes once other ways than walking count, and keeps the metres', () => {
    const { container, handlers, panel } = open(settings);
    const card = (id: string) => container.querySelector(`[data-id="${id}"]`);
    let { nearby } = settings;
    handlers.onNearby.mockImplementation((id: Amenity, next: Partial<NearbyCriterion>) => {
      nearby = { ...nearby, [id]: { ...nearby[id], ...next } };
      panel.showSettings({ ...settings, nearby }, '2026-12-28', typesFor);
    });
    expect([...ways(card('lake'))]).toHaveLength(2);
    // The last one in use stays.
    expect([...ways(card('grocery'))].map(({ disabled }) => disabled)).toEqual([
      true,
      false,
      false,
    ]);
    expect(card('grocery')?.querySelector('.limits')?.textContent).toContain('m');
    toggleWay(card('grocery'), 'Car');
    expect(card('grocery')?.textContent).toContain('the quickest one counts');
    expect(card('grocery')?.querySelectorAll('.allowances input')).toHaveLength(2);
    const [, most] = card('grocery')?.querySelectorAll('.limits input') ?? [];
    type(most, '91');
    expect(nearby.grocery.minutes).toEqual(settings.nearby.grocery.minutes);
    type(most, '12');
    expect(nearby.grocery.minutes.unacceptable).toBe(12);
    expect(nearby.grocery.unacceptable).toBe(settings.nearby.grocery.unacceptable);
    toggleWay(card('grocery'), 'On foot');
    expect(nearby.grocery.by).toEqual({ walk: false, bike: false, car: true });
  });

  const ways = (card: Element | null | undefined) =>
    card?.querySelectorAll<HTMLInputElement>('.ways input') ?? [];
  const wayName = (input: HTMLInputElement) => input.closest('label')?.textContent;
  const chosen = (card: Element | null | undefined) =>
    [...ways(card)].filter(({ checked }) => checked).map(wayName);
  function toggleWay(card: Element | null | undefined, name: string): void {
    const input = [...ways(card)].find((each) => wayName(each) === name);
    if (!input) throw new Error(`no ${name}`);
    input.checked = !input.checked;
    input.dispatchEvent(new Event('input'));
  }
});

describe('ways to what is nearby', () => {
  const place: Place = {
    cell: 'x',
    position: [23.7, 61.5],
    postalCode: '33720',
    municipality: 'Tampere',
    areaName: '33720 Hervanta, Tampere',
    metres: { green: 100, forest: 1440, lake: null },
    services: { ...servicesAt400(), grocery: { metres: 1440, name: 'On foot' } },
    rides: {
      bike: { grocery: { seconds: 400, name: 'By bike' }, forest: { seconds: 301, name: null } },
      car: {
        grocery: { seconds: 100, name: 'By car' },
        swimmingHall: { seconds: null, name: null },
      },
    },
  };
  const by = (...ways: NearbyWay[]) => ({
    walk: ways.includes('walk'),
    bike: ways.includes('bike'),
    car: ways.includes('car'),
  });
  const at = (amenity: Amenity, hasRides: boolean, ...ways: NearbyWay[]) => {
    const settings = { ...defaultNearby()[amenity], by: by(...ways) };
    const criterion = nearbyCriterion(amenity, settings, hasRides);
    const value = criterion.valueAt(place);
    return [value, criterion.summarize(value, place), criterion.footnote?.(place)];
  };

  it('counts the quickest of those chosen, with parking and traffic, and names what it leads to', () => {
    expect(at('grocery', true, 'walk')).toEqual([1440, '1,440 m', 'On foot']);
    // 1,440 m at 1.2 m/s.
    expect(at('grocery', true, 'walk', 'bike')).toEqual([7, '7 min by bike', 'By bike']);
    // 100 s with a fifth more for traffic is 2 minutes, and parking takes 3.
    expect(at('grocery', true, 'walk', 'bike', 'car')).toEqual([5, '5 min by car', 'By car']);
    expect(at('grocery', true, 'car')).toEqual([5, '5 min', 'By car']);
    expect(at('forest', true, 'walk', 'bike')).toEqual([6, '6 min by bike', undefined]);
  });

  it('falls back to walking without times by bike and car', () => {
    expect(at('grocery', false, 'car')).toEqual([1440, '1,440 m', 'On foot']);
  });

  it('gives no points for what is out of reach', () => {
    expect(at('swimmingHall', true, 'car')).toEqual([Infinity, 'over 90 min', '']);
  });

  it('survive storage, and start afresh when damaged', () => {
    const load = (beach: unknown) => parseSettings({ nearby: { beach } })?.nearby?.beach;
    const start = defaultNearby().beach;
    const saved = { ...start, weight: 4, by: by('bike', 'car'), parkingMinutes: 8 };
    expect(load(saved)).toEqual(saved);
    expect(load({ ...saved, by: by() })).toEqual({ ...start, weight: 4 });
    expect(load({ ...saved, minutes: { ideal: 9, unacceptable: 3 } })?.weight).toBe(4);
  });
});

describe('scoreCard', () => {
  const place = {
    cell: 'x',
    position: [23.7, 61.5] as [number, number],
    postalCode: '33720',
    municipality: 'Tampere',
    areaName: '33720 Hervanta, Tampere',
    metres: { green: 100, forest: 300, lake: 900 },
    services: servicesAt400(),
  };
  const inUse = (id: string, more: Partial<CriterionSettings> = {}) => ({
    id,
    brief: `brief ${id}`,
    settings: criterion(0, 100, 1, more),
    valueAt: () => null,
    summarize: (value: number | null) => (value === null ? 'not known' : `${value} m`),
  });
  const show = (values: Record<string, number | null>, more?: Partial<CriterionSettings>) => {
    const criteria = Object.keys(values).map((id) => inUse(id, more));
    const result = scorePlace(criteria.map((c) => ({ ...c, value: values[c.id] ?? null })));
    if (!result) throw new Error('no score');
    return scoreCard({ place, result }, criteria, { color: '#123456', topShare: 0.034 });
  };
  const bars = (card: HTMLElement) =>
    [...card.querySelectorAll<HTMLElement>('.score-bar')].map((bar) =>
      bar.classList.contains('is-missing')
        ? 'missing'
        : (bar.firstElementChild as HTMLElement).style.width,
    );

  it('shows points as bars, with the values and the rank', () => {
    const card = show({ lake: 25, shop: 100 });
    expect(bars(card)).toEqual(['75%', '0%']);
    expect(card.textContent).toContain('Score 38');
    expect(card.textContent).toContain('Top 4 %');
    expect(card.textContent).toContain('brief lake25 m');
  });

  it('adds what a value rests on below it', () => {
    const result = scorePlace([{ ...inUse('shop'), value: 40 }]);
    if (!result) throw new Error('no score');
    const card = scoreCard(
      { place, result },
      [{ ...inUse('shop'), footnote: ({ municipality }) => `in ${municipality}` }],
      { color: undefined, topShare: null },
    );
    expect(card.querySelector('.score-card-footnote')?.textContent).toBe('in Tampere');
    const withTrip = scoreCard(
      { place, result },
      [{ ...inUse('shop'), footnote: (_, trip) => trip ?? 'no transfers' }],
      { color: undefined, topShare: null },
      { trips: new Map([['shop', 'no transfers: Bus 8B']]) },
    );
    expect(withTrip.querySelector('.score-card-footnote')?.textContent).toBe(
      'no transfers: Bus 8B',
    );
  });

  it('tells a missing value from a poor one, and marks what rules a place out', () => {
    const missing = show({ lake: null, shop: 100 });
    expect(bars(missing)).toEqual(['missing', '0%']);
    expect(missing.textContent).toContain('not known');
    const ruledOut = show({ lake: 101, shop: 10 }, { ruleOut: true });
    expect([...ruledOut.querySelectorAll('.warning')].map((e) => e.textContent)).toEqual(['101 m']);
  });
});

describe('listSources', () => {
  const base = {
    server: describeServer('https://api.transitous.org'),
    carServer: null,
    isFailing: false,
    isCarFailing: false,
    feed: { validFrom: '2026-12-13', validTo: '2027-04-11', feedTimestamp: null },
    fetched: { prices: { fetchedAt: '2026-12-25T14:07:18.366Z' } },
    priceKind: 'sale',
    priceTable: table(['2023', '2024', '2025'], {}),
  } as const;

  it('tells the online service from an engine of one’s own', () => {
    const [transit, car] = listSources(base);
    expect(transit).toMatchObject({ place: 'online' });
    expect(transit?.detail).toContain('api.transitous.org');
    expect(car?.place).toBe('none');
    const own = describeServer('http://localhost:8080');
    const [ownTransit, ownCar] = listSources({ ...base, server: own, carServer: own });
    expect([ownTransit?.place, ownCar?.place]).toEqual(['local', 'local']);
    expect(ownCar?.detail).toContain('localhost:8080');
    expect(describeServer('https://motis.example.com').place).toBe('elsewhere');
  });

  it('dates the price data, also without a download date', () => {
    const detail = (used: Parameters<typeof listSources>[0]) =>
      listSources(used).find(({ what }) => what === 'Sale prices')?.detail;
    expect(detail(base)).toBe('Statistics Finland, averages of 2023–2025, downloaded 25 Dec 2026');
    expect(detail({ ...base, fetched: {} })).toBe('Statistics Finland, averages of 2023–2025');
  });
});

describe('buildScoreCells', () => {
  const [lat, lon] = cellToLatLng(latLngToCell(61.45, 23.85, 9));
  const areas: PostalAreaCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: { postalCode: '33720', name: 'Hervanta', municipality: 'Tampere' },
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [23, 61],
              [24, 61],
              [24, 62],
              [23, 62],
              [23, 61],
            ],
          ],
        },
      },
    ],
  };
  const service = (type: Target['type'], name: string, north: number): Target => ({
    type,
    name,
    position: [lon, lat + north],
  });
  const services = [
    service('grocery', 'Far', 0.02),
    service('grocery', 'Near', 0.01),
    ...scoredServices.filter((type) => type !== 'grocery').map((type) => service(type, type, 0.02)),
    service('college', 'Not scored', 0),
  ];
  /** A square of about 22 m pixels around the hexagon, with homes in its first rows. */
  const raster = (homeRows: number, code: number): Raster => ({
    width: 100,
    height: 60,
    west: lon - 0.02,
    north: lat + 0.006,
    stepLon: 0.0004,
    stepLat: 0.0002,
    valueAt: (_, row) => (row < homeRows ? code : 3111),
  });

  it('keeps hexagons with enough homes, with their postal code', () => {
    const cells = buildScoreCells(raster(60, 1121), areas, services);
    const middle = cells.find(({ cell }) => cell === latLngToCell(lat, lon, 9));
    // 1,112 m to the shop, with a detour of 30 %; no green areas or lakes at all.
    expect(middle).toMatchObject({
      postalCode: '33720',
      greenM: null,
      forestM: null,
      lakeM: null,
      services: {
        grocery: { metres: 1450, name: 'Near' },
        school: { metres: 2890, name: 'school' },
      },
    });
    expect(middle?.residentialShare).toBeGreaterThan(0.95);
    expect(cells.every(({ residentialShare }) => residentialShare >= 0.05)).toBe(true);
  });

  it('fails when a kind of service is missing altogether', () => {
    const without = services.filter(({ type }) => type !== 'school');
    expect(() => buildScoreCells(raster(60, 1121), areas, without)).toThrow('"school"');
  });

  it('counts connected forest as a forest only when it is large enough', () => {
    // Forest fills everything south of the homes, which is far more than 20 ha...
    const near = (cells: ReturnType<typeof buildScoreCells>) =>
      cells.find(({ cell }) => cell === latLngToCell(lat, lon, 9));
    const large = near(buildScoreCells(raster(35, 1121), areas, services));
    expect(large?.forestM).toBeGreaterThan(0);
    expect(large?.forestM).toBe(large?.greenM);
    // ...or a strip of three rows, about 14 ha, which is only a green area.
    const strip = { ...raster(35, 1121) };
    const { valueAt } = strip;
    const small = near(
      buildScoreCells(
        { ...strip, valueAt: (x, y) => (y < 38 ? valueAt(x, y) : 2111) },
        areas,
        services,
      ),
    );
    expect(small?.greenM).toBe(large?.greenM);
    expect(small?.forestM).toBeNull();
  });

  it('leaves out other land, and places outside the study area', () => {
    expect(buildScoreCells(raster(60, 1211), areas, services)).toEqual([]);
    expect(buildScoreCells(raster(60, 1121), { ...areas, features: [] }, services)).toEqual([]);
  });
});

describe('findPatches', () => {
  /** One letter per pixel; pixels are about 111 m high and 53 m wide. */
  const map = (rows: string[]): Raster => ({
    width: rows[0]?.length ?? 0,
    height: rows.length,
    west: 23,
    north: 61.5,
    stepLon: 0.001,
    stepLat: 0.001,
    valueAt: (column, row) => (rows[row]?.[column] === 'g' ? 1411 : 2111),
  });
  const green = new Set([1411]);
  const at = (column: number, row: number): [number, number] => [
    23 + (column + 0.5) * 0.001,
    61.5 - (row + 0.5) * 0.001,
  ];

  it('skips patches that are too small, however near', () => {
    // A pixel is about 5,900 square metres. Pixels touching at a corner are not connected.
    const raster = map(['.g......', 'g.....gg', '......gg']);
    expect(findPatches(raster, green, 5000).nearest(at(2, 1))).toBeCloseTo(106.1, 0);
    expect(findPatches(raster, green, 20_000).nearest(at(2, 1))).toBeCloseTo(212.3, 0);
    expect(findPatches(raster, green, 30_000).nearest(at(2, 1))).toBeNull();
  });

  it('finds the nearest one although pixels are not square', () => {
    // Two columns away is nearer than one row away.
    const raster = map(['..g..', '.....', '....g']);
    expect(findPatches(raster, green, 0).nearest(at(2, 2))).toBeCloseTo(106.1, 0);
    expect(findPatches(raster, green, 0).nearest(at(4, 2))).toBe(0);
  });

  it('gives points along the edges, and none inside or too far away', () => {
    const raster = map(['.......', '..ggg..', '..ggg..', '..ggg..', '......g']);
    const { edgesWithin } = findPatches(raster, green, 20_000);
    const near = edgesWithin(at(0, 2), 230).map((point) => point.map((x) => x.toFixed(4)).join());
    const text = (column: number, row: number) =>
      at(column, row)
        .map((x) => x.toFixed(4))
        .join();
    expect(near).toContain(text(2, 2));
    expect(near).toContain(text(4, 2));
    // Surrounded by the patch, and in a patch that is too small.
    expect(near).not.toContain(text(3, 2));
    expect(near).not.toContain(text(6, 4));
    expect(edgesWithin(at(0, 2), 50)).toEqual([]);
  });
});

describe('grocery shops', () => {
  it('reads points and buildings, without duty-free shops and kiosks', () => {
    const shops = parseGroceries({
      elements: [
        { lat: 61.5, lon: 23.7, tags: { name: 'Sale' } },
        { center: { lat: 61.6, lon: 23.8 }, tags: { brand: 'Lidl' } },
        { lat: 61.4, lon: 23.6, tags: { name: 'Duty Free Shop' } },
        { lat: 61.4, lon: 23.6, tags: { name: 'Kesäkioski' } },
        { lat: 61.7, lon: 23.9, tags: {} },
      ],
    });
    expect(shops.map(({ position }) => position)).toEqual([
      [23.7, 61.5],
      [23.8, 61.6],
      [23.9, 61.7],
    ]);
  });

  it('fails when the answer is empty or cut off', () => {
    expect(() => parseGroceries({ elements: [] })).toThrow('no shops');
    expect(() => parseGroceries({ elements: [], remark: 'Query timed out' })).toThrow('timed out');
  });
});

describe('readTiff', () => {
  it.each([true, false])('reads a tiled grid (little-endian: %s)', (little) => {
    const raster = readTiff(tiff(little));
    expect(raster).toMatchObject({ width: 3, height: 2, west: 23, north: 62, stepLat: 0.25 });
    // Tiles of 2 by 2: the third column starts the second tile.
    const rows = [0, 1].map((row) => [0, 1, 2].map((column) => raster.valueAt(column, row)));
    expect(rows).toEqual([
      [1, 2, 5],
      [3, 4, 7],
    ]);
  });

  it('rejects what it cannot read', () => {
    expect(() => readTiff(new TextEncoder().encode('<ows:ExceptionReport>'))).toThrow('Not a TIFF');
    expect(() => readTiff(tiff(true, { 259: [5] }))).toThrow('uncompressed');
    expect(() => readTiff(tiff(true, { 34735: [1, 1, 0, 1, 2048, 0, 1, 3067] }))).toThrow('WGS84');
  });

  function tiff(little: boolean, changes: Record<number, number[]> = {}): Uint8Array {
    const data = 2000;
    const shorts: Record<number, number[]> = {
      256: [3],
      257: [2],
      258: [16],
      259: [1],
      277: [1],
      322: [2],
      323: [2],
      324: [data, data + 8],
      325: [8, 8],
      34735: [1, 1, 0, 1, 2048, 0, 1, 4326],
      ...changes,
    };
    const view = new DataView(new ArrayBuffer(data + 16));
    view.setUint16(0, little ? 0x4949 : 0x4d4d);
    view.setUint16(2, 42, little);
    view.setUint32(4, 8, little);
    const tags = Object.entries(shorts);
    view.setUint16(8, tags.length + 1, little);
    let free = 500;
    const entry = (index: number, tag: number, kind: number, values: number[]) => {
      const at = 10 + index * 12;
      const size = kind === 3 ? 2 : 8;
      view.setUint16(at, tag, little);
      view.setUint16(at + 2, kind, little);
      view.setUint32(at + 4, values.length, little);
      let start = at + 8;
      if (values.length * size > 4) {
        view.setUint32(at + 8, free, little);
        start = free;
        free += values.length * size;
      }
      for (const [i, value] of values.entries()) {
        if (kind === 3) view.setUint16(start + i * size, value, little);
        else view.setFloat64(start + i * size, value, little);
      }
    };
    for (const [i, [tag, values]] of tags.entries()) entry(i, Number(tag), 3, values);
    entry(tags.length, 34264, 12, [0.5, 0, 0, 23, 0, -0.25, 0, 62, 0, 0, 0, 0, 0, 0, 0, 1]);
    for (let i = 0; i < 8; i++) view.setUint16(data + i * 2, i + 1, little);
    return new Uint8Array(view.buffer);
  }
});
