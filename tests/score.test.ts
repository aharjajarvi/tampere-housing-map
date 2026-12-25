import { cellToLatLng, gridDisk, latLngToCell } from 'h3-js';
import { describe, expect, it, vi } from 'vitest';
import { buildScoreCells } from '../pipeline/score/convert';
import { readTiff, type Raster } from '../pipeline/tiff';
import { score as config } from '../src/config';
import type { PriceData } from '../src/prices';
import type { PostalAreaCollection, PriceTable } from '../src/prices/types';
import type {
  CarQuery,
  CarRoutingProvider,
  ReachedStop,
  RoutingProvider,
} from '../src/routing/types';
import { bestPlaces } from '../src/score/best';
import { carMinutes, DestinationCarTimes, requestCarTimes } from '../src/score/carTimes';
import { DestinationTimes } from '../src/score/destinations';
import { createScorePanel } from '../src/score/panel';
import { recentPrice, startingLimits, typesFor } from '../src/score/price';
import { pointsFor, scorePlace, type CriterionSettings } from '../src/score/scoring';
import {
  defaultCar,
  defaultPrice,
  defaultTransit,
  loadSettings,
  saveSettings,
  type ScoreSettings,
} from '../src/score/settings';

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

describe('bestPlaces', () => {
  it('takes the highest scores that are far enough apart', () => {
    // 0.01 degrees of latitude is about 1.1 km.
    const at = (cell: string, lat: number, score: number) => ({
      cell,
      position: [23.7, lat] as [number, number],
      score,
    });
    const places = [at('a', 61.5, 80), at('b', 61.501, 90), at('c', 61.52, 70), at('d', 61.55, 60)];
    expect(bestPlaces(places, 2, 1000).map(({ cell }) => cell)).toEqual(['b', 'c']);
    expect(bestPlaces(places, 10, 1000)).toHaveLength(3);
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

  it('uses the newest price of the last three years', () => {
    expect(recentPrice(sale, 'b', 'flat2')).toMatchObject({ price: 2000, period: '2023' });
    expect(recentPrice(sale, 'c', 'flat2')).toBeNull();
    expect(recentPrice(sale, 'unknown', 'flat2')).toBeNull();
  });

  it('starts with limits between the cheapest and dearest areas, without old prices', () => {
    const data = { sale } as PriceData;
    expect(startingLimits('sale', 'flat2', data)).toEqual({ ideal: 1200, unacceptable: 2800 });
  });
});

describe('score settings', () => {
  const settings: ScoreSettings = {
    destinations: [
      {
        id: '1',
        name: 'Work',
        position: [23.7, 61.5],
        time: '08:00',
        transit: defaultTransit(),
        car: { ...defaultCar(), enabled: true },
      },
    ],
    price: defaultPrice({ ideal: 2000, unacceptable: 4000 }),
  };
  const storage = () => {
    const items = new Map<string, string>();
    return {
      getItem: (key: string) => items.get(key) ?? null,
      setItem: (key: string, value: string) => void items.set(key, value),
    };
  };

  it('come back as they were saved', () => {
    const store = storage();
    expect(loadSettings(store)).toEqual({});
    saveSettings(store, settings);
    expect(loadSettings(store)).toEqual(settings);
  });

  it('gain car settings when saved before there were any', () => {
    const [work] = settings.destinations;
    const old = { ...settings, destinations: [{ ...work, car: undefined }] };
    const loaded = loadSettings({ getItem: () => JSON.stringify(old) });
    expect(loaded.destinations).toEqual([{ ...work, car: defaultCar() }]);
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
    const getItem = () => JSON.stringify(damaged);
    expect(loadSettings({ getItem })).toEqual({ destinations: [work] });
    expect(loadSettings({ getItem: () => '{oops' })).toEqual({});
  });
});

describe('DestinationTimes', () => {
  it('sends one request per place and time, not for weights or names', async () => {
    vi.useFakeTimers();
    try {
      const reachableStops = vi.fn<() => Promise<ReachedStop[]>>().mockResolvedValue([]);
      const provider: RoutingProvider = { id: 'test', attribution: '', reachableStops };
      const times = new DestinationTimes(provider, '2026-12-28', () => undefined);
      const work = {
        id: '1',
        name: 'Work',
        position: [23.7, 61.5] as [number, number],
        time: '08:00',
        transit: defaultTransit(),
        car: defaultCar(),
      };
      times.update([work]);
      expect(times.status('1')).toBe('loading');
      await vi.advanceTimersByTimeAsync(1000);
      expect(times.times('1')?.size).toBeGreaterThan(0);

      times.update([{ ...work, name: 'Office', transit: { ...work.transit, weight: 5 } }]);
      await vi.advanceTimersByTimeAsync(1000);
      expect(reachableStops).toHaveBeenCalledTimes(1);
      expect(reachableStops).toHaveBeenCalledWith(
        expect.objectContaining({ arriveBy: true, time: new Date('2026-12-28T06:00:00Z') }),
        expect.anything(),
      );

      times.update([{ ...work, time: '09:00' }]);
      await vi.advanceTimersByTimeAsync(1000);
      expect(reachableStops).toHaveBeenCalledTimes(2);

      times.update([]);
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
  const engine = (time: (query: CarQuery, index: number) => number | null) => {
    const carTimes = vi.fn<CarRoutingProvider['carTimes']>((query) =>
      Promise.resolve(query.origins.map((_, index) => time(query, index))),
    );
    return { attribution: '', carTimes };
  };
  const request = (provider: CarRoutingProvider) =>
    requestCarTimes(provider, cells, [23.7, 61.5], new AbortController().signal);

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
    expect(provider.carTimes).toHaveBeenCalledTimes(2);
    expect(provider.carTimes.mock.calls[1]?.[0].origins).toHaveLength(7);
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
    // Everything around it takes nearly the whole hour.
    const far = engine(({ origins }, index) =>
      (origins[index] && asCell(origins[index])) === middle ? null : 3550,
    );
    expect((await request(far))?.get(middle)).toBe(Infinity);
    expect(far.carTimes).toHaveBeenCalledTimes(1);
  });

  it('has no times when the destination is off the roads', async () => {
    expect(await request(engine(() => null))).toBeNull();
  });

  it('sends requests only for new places, and again after a failure', async () => {
    const provider = engine(() => 600);
    const update = () => times.update([work]);
    const times = new DestinationCarTimes(provider, cells, () => update());
    let work = {
      id: '1',
      name: 'Work',
      position: [23.7, 61.5] as [number, number],
      time: '08:00',
      transit: defaultTransit(),
      car: defaultCar(),
    };
    update();
    expect(provider.carTimes).not.toHaveBeenCalled();

    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    provider.carTimes.mockRejectedValueOnce(new Error('off'));
    work = { ...work, car: { ...work.car, enabled: true } };
    update();
    expect(times.status('1')).toBe('loading');
    await vi.waitFor(() => expect(times.status('1')).toBe('failed'));
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
    expect(provider.carTimes).toHaveBeenCalledTimes(1);

    times.retry('1');
    await vi.waitFor(() => expect(times.status('1')).toBe('ready'));
    work = { ...work, time: '09:00', car: { ...work.car, trafficPercent: 50 } };
    update();
    expect(provider.carTimes).toHaveBeenCalledTimes(2);

    work = { ...work, position: [23.71, 61.5] };
    update();
    expect(times.times('1')).toBeNull();
    await vi.waitFor(() => expect(times.status('1')).toBe('ready'));
    expect(provider.carTimes).toHaveBeenCalledTimes(3);
  });
});

describe('createScorePanel', () => {
  function open(settings: ScoreSettings, hasCarTimes = true) {
    const container = document.createElement('div');
    const handlers = {
      onClose: vi.fn(),
      onReset: vi.fn(),
      onAdding: vi.fn(),
      onRemove: vi.fn(),
      onDestination: vi.fn(),
      onTransit: vi.fn(),
      onCar: vi.fn(),
      onPrice: vi.fn(),
      onPriceChoice: vi.fn(),
      onRetry: vi.fn(),
      onBest: vi.fn(),
      onDeselect: vi.fn(),
    };
    const panel = createScorePanel(container, '28 Dec 2026', hasCarTimes, handlers);
    panel.showSettings(settings, typesFor);
    return { container, handlers, panel };
  }
  const settings: ScoreSettings = {
    destinations: [],
    price: defaultPrice({ ideal: 2000, unacceptable: 4000 }),
  };

  function type(input: Element | undefined, value: string): void {
    (input as HTMLInputElement).value = value;
    input?.dispatchEvent(new Event('input'));
  }

  it('passes on valid limits only, and says what is wrong with others', () => {
    const { container, handlers } = open(settings);
    const [ideal] = container.querySelectorAll('.limits input');
    const problem = container.querySelector('.criterion .warning') as HTMLElement;
    type(ideal, '5000');
    expect(handlers.onPrice).not.toHaveBeenCalled();
    expect(problem.hidden).toBe(false);
    type(ideal, '2500');
    expect(handlers.onPrice).toHaveBeenCalledWith({ ideal: 2500, unacceptable: 4000 });
    expect(problem.hidden).toBe(true);
    expect(container.querySelector('summary')?.textContent).toBe('2,500 to 4,000 €/m²');
  });

  it('stops offering destinations at the maximum', () => {
    const destinations = Array.from({ length: config.maxDestinations }, (_, i) => ({
      id: String(i),
      name: `Place ${i}`,
      position: [23.7, 61.5] as [number, number],
      time: '08:00',
      transit: defaultTransit(),
      car: defaultCar(),
    }));
    const { container } = open({ ...settings, destinations });
    const add = [...container.querySelectorAll('button')].find(
      ({ textContent }) => textContent === 'Add destination',
    );
    expect(add?.disabled).toBe(true);
    // Public transport and car for each destination, and the price.
    expect(container.querySelectorAll('.criterion')).toHaveLength(2 * config.maxDestinations + 1);
  });

  const work = {
    id: '1',
    name: 'Work',
    position: [23.7, 61.5] as [number, number],
    time: '08:00',
    transit: defaultTransit(),
    car: { ...defaultCar(), enabled: true },
  };

  it('passes on whole allowances within range only', () => {
    const { container, handlers } = open({ ...settings, destinations: [work] });
    const [traffic, parking] = container.querySelectorAll('.criterion:nth-child(2) .limits input');
    type(traffic, '-5');
    type(parking, '2.5');
    expect(handlers.onCar).not.toHaveBeenCalled();
    expect(traffic?.getAttribute('aria-invalid')).toBe('true');
    type(traffic, '35');
    expect(handlers.onCar).toHaveBeenCalledWith('1', { trafficPercent: 35 });
  });

  it('shows cars as unavailable without an engine, also when they were in use', () => {
    const { container } = open({ ...settings, destinations: [work] }, false);
    const input = container.querySelector<HTMLInputElement>('.criterion:nth-child(2) input');
    expect(input?.disabled).toBe(true);
    expect(input?.checked).toBe(false);
    expect(container.textContent).toContain('Car times need a routing engine of your own');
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
    const cells = buildScoreCells(raster(60, 1121), areas);
    const middle = cells.find(({ cell }) => cell === latLngToCell(lat, lon, 9));
    expect(middle).toMatchObject({ postalCode: '33720' });
    expect(middle?.residentialShare).toBeGreaterThan(0.95);
    expect(cells.every(({ residentialShare }) => residentialShare >= 0.05)).toBe(true);
  });

  it('leaves out other land, and places outside the study area', () => {
    expect(buildScoreCells(raster(60, 1211), areas)).toEqual([]);
    expect(buildScoreCells(raster(60, 1121), { ...areas, features: [] })).toEqual([]);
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
