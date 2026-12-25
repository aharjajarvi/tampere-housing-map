import { cellToChildren, cellToLatLng, gridDisk } from 'h3-js';
import { coverage, score } from '../config';
import type { LonLat } from '../geo';
import type { CarRoutingProvider } from '../routing/types';
import type { CarSettings, Destination } from './settings';

/**
 * Seconds of driving per hexagon, without traffic. Infinity when it takes longer
 * than was asked for, null when no road was found although there are some around.
 */
export type CarSeconds = ReadonlyMap<string, number | null>;

export type CarStatus = 'idle' | 'loading' | 'failed' | 'unreachable' | 'ready';

/** Neighbours faster than the limit by this much mean that a missing time is not a long one. */
const LIMIT_MARGIN_SEC = 5 * 60;

/** Whole minutes from door to door, rounded up. */
export function carMinutes(
  seconds: number,
  { trafficPercent, parkingMinutes }: Pick<CarSettings, 'trafficPercent' | 'parkingMinutes'>,
): number {
  return Math.ceil((seconds * (100 + trafficPercent)) / 6000) + parkingMinutes;
}

/** Null when no hexagon is within reach: the destination is far away or off the roads. */
export async function requestCarTimes(
  provider: CarRoutingProvider,
  cells: readonly string[],
  destination: LonLat,
  signal: AbortSignal,
): Promise<CarSeconds | null> {
  const { maxMinutes } = score.car;
  const ask = (points: readonly string[]) =>
    provider.carTimes({ destination, origins: points.map(centre), maxMinutes }, signal);

  const found = new Map<string, number>();
  for (const [index, seconds] of (await ask(cells)).entries()) {
    const cell = cells[index];
    if (cell !== undefined && seconds !== null) found.set(cell, seconds);
  }
  if (found.size === 0) return null;

  // The engine does not say why a time is missing. Close to the destination it is
  // because the middle of the hexagon is by a private or cut-off road.
  const cutOff = cells.filter(
    (cell) =>
      !found.has(cell) &&
      gridDisk(cell, 2).some(
        (near) => (found.get(near) ?? Infinity) < maxMinutes * 60 - LIMIT_MARGIN_SEC,
      ),
  );
  const times = new Map<string, number | null>(
    cells.map((cell) => [cell, found.get(cell) ?? Infinity]),
  );
  if (cutOff.length === 0) return times;
  const parts = cutOff.map((cell) => cellToChildren(cell, coverage.h3Resolution + 1));
  const answers = await ask(parts.flat());
  let start = 0;
  for (const [index, cell] of cutOff.entries()) {
    const end = start + (parts[index]?.length ?? 0);
    const known = answers
      .slice(start, end)
      .filter((seconds) => seconds !== null)
      .sort((a, b) => a - b);
    times.set(cell, known[Math.floor(known.length / 2)] ?? null);
    start = end;
  }
  return times;
}

function centre(cell: string): LonLat {
  const [lat, lon] = cellToLatLng(cell);
  return [lon, lat];
}

/** Car times to every destination, each requested only when its place changes. */
export class DestinationCarTimes {
  readonly #provider: CarRoutingProvider;
  readonly #cells: readonly string[];
  readonly #onChange: () => void;
  readonly #entries = new Map<
    string,
    { key: string; pending: AbortController; status: CarStatus; times: CarSeconds | null }
  >();

  constructor(provider: CarRoutingProvider, cells: readonly string[], onChange: () => void) {
    this.#provider = provider;
    this.#cells = cells;
    this.#onChange = onChange;
  }

  /** Requests what is new. Times stay known while a destination's car switch is off. */
  update(destinations: readonly Destination[]): void {
    const ids = new Set(destinations.map(({ id }) => id));
    for (const id of this.#entries.keys()) if (!ids.has(id)) this.#forget(id);
    for (const { id, position, car } of destinations) {
      const key = position.join();
      const entry = this.#entries.get(id);
      if (entry && entry.key !== key) this.#forget(id);
      if (car.enabled && !this.#entries.has(id)) void this.#load(id, position, key);
    }
  }

  status(id: string): CarStatus {
    return this.#entries.get(id)?.status ?? 'idle';
  }

  /** Null until the times are there. */
  times(id: string): CarSeconds | null {
    return this.#entries.get(id)?.times ?? null;
  }

  /** Forgets a failed request. The next `update` sends it again. */
  retry(id: string): void {
    this.#forget(id);
    this.#onChange();
  }

  #forget(id: string): void {
    this.#entries.get(id)?.pending.abort();
    this.#entries.delete(id);
  }

  async #load(id: string, position: LonLat, key: string): Promise<void> {
    const pending = new AbortController();
    const show = (status: CarStatus, times: CarSeconds | null = null) =>
      this.#entries.set(id, { key, pending, status, times });
    show('loading');
    try {
      const times = await requestCarTimes(this.#provider, this.#cells, position, pending.signal);
      if (pending.signal.aborted) return;
      show(times ? 'ready' : 'unreachable', times);
    } catch (error) {
      if (pending.signal.aborted) return;
      console.error(error);
      show('failed');
    }
    this.#onChange();
  }
}
