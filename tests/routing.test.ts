import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRoutingProvider } from '../src/routing/create';
import { FixtureProvider } from '../src/routing/FixtureProvider';
import { MotisStreetProvider } from '../src/routing/MotisStreetProvider';
import { MotisProvider } from '../src/routing/MotisProvider';
import { QueuedProvider } from '../src/routing/QueuedProvider';
import type { ReachedStop, ReachQuery, RoutingProvider } from '../src/routing/types';

const query: ReachQuery = {
  origin: [23.761, 61.4981],
  time: new Date('2027-01-12T06:00:00Z'),
  maxMinutes: 60,
};

describe('MotisProvider', () => {
  const provider = new MotisProvider({
    baseUrl: 'https://motis.test/',
    attribution: 'x',
  });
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
    await expect(provider.reachableStops({ ...query, maxMinutes: 91 })).rejects.toThrow(RangeError);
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

describe('MotisStreetProvider', () => {
  const provider = new MotisStreetProvider({
    baseUrl: 'http://motis.test:8080/',
    vehicle: 'car',
    attribution: 'x',
  });
  const fetchMock = vi.fn<typeof fetch>();
  const query = {
    destination: [23.761, 61.4981] as [number, number],
    origins: [
      [23.851, 61.451],
      [23.508, 61.478],
    ] as [number, number][],
    maxMinutes: 60,
  };

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('asks for drives to the destination, latitude first', async () => {
    fetchMock.mockResolvedValue(Response.json([{ duration: 781 }, {}]));
    expect(await provider.times(query)).toEqual([781, null]);
    const [address, init] = fetchMock.mock.calls[0] ?? [];
    expect(address).toBe('http://motis.test:8080/api/v1/one-to-many');
    expect(JSON.parse(String(init?.body))).toEqual({
      one: '61.49810;23.76100',
      many: ['61.45100;23.85100', '61.47800;23.50800'],
      mode: 'CAR',
      max: 3600,
      maxMatchingDistance: 250,
      arriveBy: true,
    });
  });

  it('fails on error statuses and answers of the wrong length', async () => {
    fetchMock.mockResolvedValueOnce(new Response('', { status: 422 }));
    await expect(provider.times(query)).rejects.toThrow('422');
    fetchMock.mockResolvedValueOnce(Response.json([{ duration: 781 }]));
    await expect(provider.times(query)).rejects.toThrow(/Unexpected response/);
  });
});

describe('QueuedProvider', () => {
  it('sends one query at a time, skips cancelled ones and carries on after a failure', async () => {
    const answers: { resolve: () => void; reject: () => void }[] = [];
    const reachableStops = vi.fn<RoutingProvider['reachableStops']>(
      () =>
        new Promise<ReachedStop[]>((resolve, reject) =>
          answers.push({ resolve: () => resolve([]), reject: () => reject(new Error('refused')) }),
        ),
    );
    const queue = new QueuedProvider({ id: 'x', attribution: '', reachableStops });
    const cancelled = new AbortController();
    const first = queue.reachableStops(query);
    const second = queue.reachableStops(query, cancelled.signal);
    const third = queue.reachableStops(query);
    await vi.waitFor(() => expect(answers).toHaveLength(1));

    cancelled.abort();
    answers[0]?.reject();
    await expect(first).rejects.toThrow('refused');
    await expect(second).rejects.toThrow();
    await vi.waitFor(() => expect(answers).toHaveLength(2));
    answers[1]?.resolve();
    expect(await third).toEqual([]);
    expect(reachableStops).toHaveBeenCalledTimes(2);
  });
});

describe('createRoutingProvider', () => {
  const fetchMock = vi.fn<typeof fetch>();
  const pending = () => new Promise<Response>(() => undefined);
  beforeEach(() => {
    fetchMock.mockReset().mockImplementation(pending);
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  async function send(baseUrl: string) {
    const provider = createRoutingProvider(baseUrl);
    for (let i = 0; i < 2; i++) void provider.reachableStops(query);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const { searchParams } = new URL(String(fetchMock.mock.calls[0]?.[0]));
    return { provider, atOnce: fetchMock.mock.calls.length, searchParams };
  }

  it('sends one request at a time to the hosted service, and credits it', async () => {
    const { provider, atOnce, searchParams } = await send('https://api.transitous.org');
    expect(atOnce).toBe(1);
    expect(searchParams.has('useRoutedTransfers')).toBe(false);
    expect(provider.attribution).toContain('transitous.org');
  });

  it("asks a server of one's own for changes along streets, without waiting", async () => {
    const { provider, atOnce, searchParams } = await send('http://localhost:8080');
    expect(atOnce).toBe(2);
    expect(searchParams.get('useRoutedTransfers')).toBe('true');
    expect(provider.attribution).not.toContain('transitous.org');
  });
});
