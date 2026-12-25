import type { LonLat } from '../geo';
import type { Accuracy } from './types';

const TIMEOUT_MS = 10_000;
/** Municipalities, among the areas a place lies in. */
const MUNICIPALITY_LEVEL = 8;

export interface Found {
  readonly position: LonLat;
  readonly accuracy: Exclude<Accuracy, 'user'>;
}

/** Finds addresses on the map (spec section 6.4). */
export interface Geocoder {
  /** Null when there is no such street. Rejects when the service does not answer. */
  find(address: string): Promise<Found | null>;
}

/** Asks one's own MOTIS server, so that addresses stay on this computer. */
export class MotisGeocoder implements Geocoder {
  readonly #endpoint: string;

  constructor(baseUrl: string) {
    this.#endpoint = `${baseUrl.replace(/\/+$/, '')}/api/v1/geocode`;
  }

  async find(address: string): Promise<Found | null> {
    const wanted = parseAddress(address);
    if (!wanted) return null;
    const { street, number, municipality } = wanted;
    if (number !== '') {
      const text = `${street} ${number}, ${municipality}`;
      const building = pickMatch(await this.#search(text), wanted);
      if (building?.accuracy === 'building') return building;
    }
    return pickMatch(await this.#search(`${street}, ${municipality}`), wanted);
  }

  async #search(text: string): Promise<unknown> {
    const parameters = new URLSearchParams({ text, type: 'ADDRESS' });
    const response = await fetch(`${this.#endpoint}?${parameters}`, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`The address search returned ${response.status}`);
    return response.json();
  }
}

export interface Address {
  readonly street: string;
  /** Without the letter of the staircase; empty when there is none. */
  readonly number: string;
  readonly municipality: string;
}

/** Reads "Karosenkatu 4 A, Annala, Tampere". */
export function parseAddress(address: string): Address | null {
  const parts = address.split(',').map((part) => part.trim());
  const [first = ''] = parts;
  const municipality = parts.at(-1) ?? '';
  const [, street = '', number = ''] = /^(\D+?)\s*(?:(\d+).*)?$/.exec(first) ?? [];
  return parts.length < 2 || street === '' || municipality === ''
    ? null
    : { street, number, municipality };
}

/**
 * The building, or else its street. The search also returns names that only look alike, such
 * as Sotilaankatu for Sotilaankuja, and streets of the same name elsewhere.
 */
export function pickMatch(results: unknown, wanted: Address): Found | null {
  if (!Array.isArray(results)) throw new Error('The address search gave no list');
  const same = (a: unknown, b: string) =>
    typeof a === 'string' && a.toLowerCase() === b.toLowerCase();
  let street: Found | null = null;
  for (const result of results as readonly Partial<Record<string, unknown>>[]) {
    const { lat, lon, houseNumber, areas } = result;
    if (typeof lat !== 'number' || typeof lon !== 'number' || !Array.isArray(areas)) continue;
    const isThere = (areas as readonly { name?: unknown; adminLevel?: unknown }[]).some(
      ({ name, adminLevel }) =>
        adminLevel === MUNICIPALITY_LEVEL && same(name, wanted.municipality),
    );
    if (!isThere) continue;
    const position: LonLat = [lon, lat];
    if (houseNumber === undefined || houseNumber === '') {
      if (same(result.name, wanted.street)) street ??= { position, accuracy: 'street' };
    } else if (
      same(result.street, wanted.street) &&
      typeof houseNumber === 'string' &&
      wanted.number !== '' &&
      // "7" is also found as "7 A".
      new RegExp(`^${wanted.number}(\\D|$)`).test(houseNumber)
    ) {
      return { position, accuracy: 'building' };
    }
  }
  return street;
}
