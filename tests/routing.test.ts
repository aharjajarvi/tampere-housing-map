import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FixtureProvider } from '../src/routing/FixtureProvider';
import { MotisProvider } from '../src/routing/MotisProvider';
import type { ReachQuery } from '../src/routing/types';

const query: ReachQuery = {
  origin: [23.761, 61.4981],
  time: new Date('2027-01-12T06:00:00Z'),
  maxMinutes: 60,
};

describe('MotisProvider', () => {
  const provider = new MotisProvider({ baseUrl: 'https://motis.test/', attribution: 'x' });
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks for latitude first, UTC time and the timetable without realtime', async () => {
    fetchMock.mockResolvedValue(Response.json({ all: [] }));
    const controller = new AbortController();
    await provider.reachableStops({ ...query, arriveBy: true }, controller.signal);
    const [address, init] = fetchMock.mock.calls[0] ?? [];
    const url = new URL(String(address));
    expect(url.origin + url.pathname).toBe('https://motis.test/api/v6/one-to-all');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      one: '61.49810,23.76100',
      time: '2027-01-12T06:00:00.000Z',
      maxTravelTime: '60',
      arriveBy: 'true',
      realtimeMode: 'OFF',
    });
    expect(init?.signal?.aborted).toBe(false);
    controller.abort();
    expect(init?.signal?.aborted).toBe(true);
  });

  it('converts minutes, coordinates and connections', async () => {
    const place = { name: 'Koski', stopId: 's1', lat: 61.5, lon: 23.8 };
    fetchMock.mockResolvedValue(
      Response.json({
        all: [
          { place, duration: 12, k: 2 },
          { place: { ...place, stopId: undefined }, duration: 3, k: 0 },
        ],
      }),
    );
    expect(await provider.reachableStops(query)).toEqual([
      { id: 's1', name: 'Koski', position: [23.8, 61.5], durationSec: 720, transfers: 1 },
      { id: '61.5,23.8', name: 'Koski', position: [23.8, 61.5], durationSec: 180, transfers: null },
    ]);
  });

  it('fails on error statuses and unexpected bodies', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 503 }));
    await expect(provider.reachableStops(query)).rejects.toThrow('503');
    fetchMock.mockResolvedValueOnce(Response.json({ error: 'x' }));
    await expect(provider.reachableStops(query)).rejects.toThrow(/Unexpected response/);
  });

  it('refuses travel times above the configured maximum without a request', async () => {
    await expect(provider.reachableStops({ ...query, maxMinutes: 61 })).rejects.toThrow(RangeError);
    await expect(provider.reachableStops({ ...query, maxMinutes: 0 })).rejects.toThrow(RangeError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('FixtureProvider', () => {
  it('returns recorded stops within the limit', async () => {
    const provider = new FixtureProvider();
    const hour = await provider.reachableStops(query);
    const quarter = await provider.reachableStops({ ...query, maxMinutes: 15 });
    expect(hour.length).toBeGreaterThan(1000);
    expect(quarter.length).toBeGreaterThan(0);
    expect(quarter.length).toBeLessThan(hour.length);
    expect(Math.max(...quarter.map((stop) => stop.durationSec))).toBeLessThanOrEqual(900);
  });

  it('honours an aborted signal', async () => {
    await expect(
      new FixtureProvider().reachableStops(query, AbortSignal.abort()),
    ).rejects.toThrow();
  });
});
