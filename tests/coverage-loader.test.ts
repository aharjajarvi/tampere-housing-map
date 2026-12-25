import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { CoverageLoader, type CoverageState, type Departure } from '../src/coverage/loader';
import type { RoutingProvider } from '../src/routing/types';

const reachableStops = vi.fn<RoutingProvider['reachableStops']>();
const provider: RoutingProvider = { id: 'test', attribution: '', reachableStops };
let states: CoverageState['status'][];
let loader: CoverageLoader;

function departure(lon: number): Departure {
  return { origin: [lon, 61.5], time: new Date('2027-01-12T06:00:00Z'), arriveBy: false };
}

beforeEach(() => {
  vi.useFakeTimers();
  reachableStops.mockReset().mockResolvedValue([]);
  states = [];
  loader = new CoverageLoader(provider, (state) => states.push(state.status));
});
afterEach(() => vi.useRealTimers());

it('merges quick changes into one request for the last departure', async () => {
  loader.load(departure(23.1));
  loader.load(departure(23.2));
  loader.load(departure(23.3));
  await vi.runAllTimersAsync();
  expect(reachableStops).toHaveBeenCalledOnce();
  expect(reachableStops.mock.calls[0]?.[0]).toMatchObject({ origin: [23.3, 61.5], maxMinutes: 60 });
  expect(states).toEqual(['loading', 'loading', 'loading', 'ready']);
});

it('answers a repeated departure from the cache at once', async () => {
  loader.load(departure(23.1));
  await vi.runAllTimersAsync();
  loader.load(departure(23.2));
  await vi.runAllTimersAsync();
  states.length = 0;
  loader.load(departure(23.1));
  expect(states).toEqual(['ready']);
  expect(reachableStops).toHaveBeenCalledTimes(2);
});

it('keeps departures and arrivals apart', async () => {
  loader.load(departure(23.1));
  await vi.runAllTimersAsync();
  loader.load({ ...departure(23.1), arriveBy: true });
  await vi.runAllTimersAsync();
  expect(reachableStops.mock.calls.map(([query]) => query.arriveBy)).toEqual([false, true]);
});

it('cancels a superseded request and drops its result', async () => {
  let finish: (stops: []) => void = () => undefined;
  reachableStops.mockReturnValueOnce(new Promise((resolve) => (finish = resolve)));
  loader.load(departure(23.1));
  await vi.advanceTimersByTimeAsync(1000);
  const signal = reachableStops.mock.calls[0]?.[1];
  loader.load(null);
  expect(signal?.aborted).toBe(true);
  finish([]);
  await vi.runAllTimersAsync();
  expect(states).toEqual(['loading', 'idle']);
});

it('reports a failure, does not cache it, and can retry', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  reachableStops.mockRejectedValueOnce(new Error('503'));
  loader.load(departure(23.1));
  await vi.runAllTimersAsync();
  expect(states).toEqual(['loading', 'failed']);
  loader.retry();
  await vi.runAllTimersAsync();
  expect(states).toEqual(['loading', 'failed', 'loading', 'ready']);
});
