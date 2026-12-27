import type { LineString, Point, Position } from 'geojson';
import { distanceMetres, type LonLat } from '../../src/geo';
import type { Facility, SportCollection, SportProperties, SportType } from '../../src/sports/types';
import { tidy, webAddress } from '../services/convert';
import { simplifyLine } from '../simplify';

/** Lipas type codes, from `https://api.lipas.fi/v2/sports-site-categories`. */
export const typeByCode: Readonly<Record<number, SportType>> = {
  3220: 'beach',
  // Smaller, but just as public and with its water watched.
  3230: 'beach',
  3110: 'swimmingHall',
  3240: 'winterSwimming',
  1130: 'outdoorGym',
  4401: 'jogging',
  4402: 'skiing',
};

const facilityByProperty: Readonly<Record<string, Facility>> = {
  'toilet?': 'toilet',
  'changing-rooms?': 'changingRoom',
  'sauna?': 'sauna',
};

/** The fields used from Lipas. */
export interface LipasSite {
  readonly 'lipas-id': number;
  readonly status: string;
  readonly name?: string;
  readonly www?: string;
  readonly type: { readonly 'type-code': number };
  readonly location: {
    readonly city: { readonly 'city-code': number };
    readonly address?: string;
    readonly 'postal-office'?: string;
    readonly geometries: {
      readonly features: readonly { readonly geometry: Point | LineString }[];
    };
  };
  readonly properties?: Readonly<Record<string, unknown>>;
}

/** One page of an answer. */
export interface LipasPage {
  readonly items: readonly LipasSite[];
  readonly pagination: { readonly 'total-items': number; readonly 'total-pages': number };
}

export interface Sport extends Omit<SportProperties, 'id'> {
  readonly municipalityCode: string;
  readonly geometry:
    | { readonly type: 'Point'; readonly position: LonLat }
    | { readonly type: 'Lines'; readonly lines: readonly (readonly LonLat[])[] };
}

/** Places and tracks in use. Fails when some are missing from the pages. */
export function readSports(pages: readonly LipasPage[]): Sport[] {
  const sites = new Map(
    pages.flatMap(({ items }) => items).map((site) => [site['lipas-id'], site] as const),
  );
  const expected = pages[0]?.pagination['total-items'] ?? 0;
  if (expected === 0 || sites.size !== expected)
    throw new Error(`Got ${sites.size} of ${expected} places from Lipas`);
  return [...sites.values()].flatMap((site): Sport[] => {
    const type = typeByCode[site.type['type-code']];
    // The rest are closed, planned, or known to be wrong.
    if (type === undefined || site.status !== 'active') return [];
    const geometry = toGeometry(site, type === 'jogging' || type === 'skiing');
    if (!geometry) return [];
    const { location, properties = {} } = site;
    const address = [location.address, location['postal-office']].map((part) => tidy(part ?? null));
    const km = (name: string) => {
      const value = properties[name];
      return typeof value === 'number' && value > 0 ? value : null;
    };
    return [
      {
        type,
        name: tidy(site.name ?? null),
        address:
          address[0] === null
            ? null
            : address
                .filter((part) => part !== null)
                .map(capitalized)
                .join(', '),
        url: webAddress(site.www?.trim()),
        facilities: Object.entries(facilityByProperty).flatMap(([name, facility]) =>
          properties[name] === true ? [facility] : [],
        ),
        lengthKm: km('route-length-km'),
        litKm: km('lit-route-length-km'),
        municipalityCode: String(location.city['city-code']).padStart(3, '0'),
        geometry,
      },
    ];
  });
}

/** "TAMPERE" as "Tampere". Other words stay. */
function capitalized(text: string | null): string {
  if (text === null) return '';
  return text === text.toUpperCase()
    ? text.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (start) => start.toUpperCase())
    : text;
}

function toGeometry({ location }: LipasSite, isTrack: boolean): Sport['geometry'] | null {
  const shapes = location.geometries.features.map(({ geometry }) => geometry);
  if (isTrack) {
    const lines = shapes.flatMap((shape) =>
      shape.type === 'LineString' && shape.coordinates.length > 1
        ? [shape.coordinates.map(toLonLat)]
        : [],
    );
    return lines.length > 0 ? { type: 'Lines', lines } : null;
  }
  const [first] = shapes;
  return first?.type === 'Point' ? { type: 'Point', position: toLonLat(first.coordinates) } : null;
}

/** Heights are left out. */
const toLonLat = ([lon = 0, lat = 0]: Position): LonLat => [lon, lat];

const TOLERANCE_M = 2;

/** For the map: what is in the municipalities given. */
export function buildSports(
  sports: readonly Sport[],
  municipalities: ReadonlySet<string>,
): SportCollection {
  return {
    type: 'FeatureCollection',
    features: sports
      .filter(({ municipalityCode }) => municipalities.has(municipalityCode))
      .map(({ type, name, address, url, facilities, lengthKm, litKm, geometry }, id) => ({
        type: 'Feature',
        properties: { id, type, name, address, url, facilities, lengthKm, litKm },
        geometry:
          geometry.type === 'Point'
            ? { type: 'Point', coordinates: round(geometry.position) }
            : {
                type: 'MultiLineString',
                coordinates: geometry.lines.map((line) =>
                  simplifyLine([...line], TOLERANCE_M).map(round),
                ),
              },
      })),
  };
}

const round = ([lon = 0, lat = 0]: Position): Position => [
  Math.round(lon * 1e5) / 1e5,
  Math.round(lat * 1e5) / 1e5,
];

/** Where a walk can lead to. A track can be joined anywhere along it. */
export interface SportPoint {
  readonly type: SportType;
  readonly name: string | null;
  readonly position: LonLat;
}

const TRACK_STEP_M = 50;

export function sportPoints(sports: readonly Sport[]): SportPoint[] {
  return sports.flatMap(({ type, name, geometry }) => {
    const positions =
      geometry.type === 'Point'
        ? [geometry.position]
        : geometry.lines.flatMap((line) => pointsAlong(line, TRACK_STEP_M));
    return positions.map((position) => ({ type, name, position }));
  });
}

/** The first and last point of a line, and others at most `stepM` apart. */
export function pointsAlong(line: readonly LonLat[], stepM: number): LonLat[] {
  const [first] = line;
  if (!first) return [];
  const points: LonLat[] = [first];
  let sinceLast = 0;
  for (const [index, end] of line.entries()) {
    const start = line[index - 1];
    if (!start) continue;
    const length = distanceMetres(start, end);
    let at = 0;
    while (sinceLast + (length - at) >= stepM) {
      at += stepM - sinceLast;
      sinceLast = 0;
      const part = at / length;
      points.push([start[0] + part * (end[0] - start[0]), start[1] + part * (end[1] - start[1])]);
    }
    sinceLast += length - at;
  }
  const last = line.at(-1);
  if (last && sinceLast > 0) points.push(last);
  return points;
}
