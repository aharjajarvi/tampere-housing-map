import { cellToLatLng } from 'h3-js';
import { walking } from '../config';
import type { LonLat } from '../geo';
import type { WalkProvider } from '../routing/types';
import { cellsWithin } from './grid';

/**
 * Shape of data/processed/transit/walks.json, shared with the pipeline: walks along streets
 * between stops and the hexagons around them.
 */
export interface StopWalks {
  readonly cells: readonly string[];
  /** By `stopKey`: index in `cells` and seconds, in turns. */
  readonly stops: Readonly<Record<string, readonly number[]>>;
}

/** Stops are told apart by place, as platforms and engines name them differently. */
export function stopKey([lon, lat]: LonLat): string {
  return `${lat.toFixed(5)},${lon.toFixed(5)}`;
}

/** Seconds of walking by H3 cell. */
export type CellWalks = readonly (readonly [cell: string, seconds: number])[];

/** Places whose walks are kept. All arrivals at a destination need the same ones. */
const MAX_KEPT = 10;

/** Walks along streets, from an engine of one's own (spec section 6.3). */
export class StreetWalks {
  readonly #file: StopWalks;
  readonly #provider: WalkProvider;
  readonly #ofStops = new Map<string, CellWalks>();
  readonly #ofPlaces = new Map<string, Promise<CellWalks | null>>();

  constructor(file: StopWalks, provider: WalkProvider) {
    this.#file = file;
    this.#provider = provider;
  }

  /** Null for a stop that was not there when the file was built. */
  fromStop(position: LonLat): CellWalks | null {
    const key = stopKey(position);
    const known = this.#ofStops.get(key);
    if (known) return known;
    const packed = this.#file.stops[key];
    if (!packed) return null;
    const walks: [string, number][] = [];
    for (let i = 0; i < packed.length; i += 2) {
      const cell = this.#file.cells[packed[i] ?? -1];
      if (cell !== undefined) walks.push([cell, packed[i + 1] ?? Infinity]);
    }
    this.#ofStops.set(key, walks);
    return walks;
  }

  /** Null when the place is not near any street. Not cancelled, as others may wait for it too. */
  fromPlace(position: LonLat, maxSeconds: number): Promise<CellWalks | null> {
    const key = `${stopKey(position)} ${maxSeconds}`;
    const walks = this.#ofPlaces.get(key) ?? this.#request(position, maxSeconds);
    this.#ofPlaces.delete(key);
    this.#ofPlaces.set(key, walks);
    const [oldest] = this.#ofPlaces.keys();
    if (this.#ofPlaces.size > MAX_KEPT && oldest !== undefined) this.#ofPlaces.delete(oldest);
    // A failure must not stay, or trying again would not help.
    walks.catch(() => this.#ofPlaces.delete(key));
    return walks;
  }

  async #request(origin: LonLat, maxSeconds: number): Promise<CellWalks | null> {
    const cells = cellsWithin(origin, maxSeconds * walking.engineMaxMetresPerSec);
    const places = cells.map((cell): LonLat => {
      const [lat, lon] = cellToLatLng(cell);
      return [lon, lat];
    });
    const times = await this.#provider.walkTimes({ origin, places, maxSeconds });
    const walks = cells.flatMap((cell, index) => {
      const seconds = times[index] ?? null;
      return seconds === null ? [] : [[cell, seconds] as const];
    });
    return walks.length > 0 ? walks : null;
  }
}
