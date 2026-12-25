import type { FeatureCollection, Polygon, Position } from 'geojson';
import type { ParkCollection } from '../../src/green/types';
import { simplifyRing } from '../simplify';

/** The fields used from the city's park layer. */
export interface ParkPart {
  readonly viheralueen_nimi_ja_tunnus: string;
  readonly viheralueen_kayttoluokka: string;
  readonly pinta_ala_m2: number;
}

export type ParkPartCollection = FeatureCollection<Polygon, ParkPart> & {
  readonly numberMatched: number;
};

const TOLERANCE_M = 1.5;

/** Collects the maintenance parts of each park into one feature. */
export function buildParks(source: ParkPartCollection): ParkCollection {
  if (source.features.length === 0 || source.features.length !== source.numberMatched) {
    throw new Error(`Got ${source.features.length} of ${source.numberMatched} park parts`);
  }
  const parks = new Map<string, { polygons: Position[][][]; areaByClass: Map<string, number> }>();
  for (const { geometry, properties } of source.features) {
    const id = properties.viheralueen_nimi_ja_tunnus.trim();
    const park = parks.get(id) ?? { polygons: [], areaByClass: new Map<string, number>() };
    parks.set(id, park);
    park.polygons.push(
      geometry.coordinates.map((ring) => simplifyRing(ring, TOLERANCE_M).map(roundPosition)),
    );
    const useClass = properties.viheralueen_kayttoluokka;
    const area = (park.areaByClass.get(useClass) ?? 0) + properties.pinta_ala_m2;
    park.areaByClass.set(useClass, area);
  }
  return {
    type: 'FeatureCollection',
    features: [...parks].map(([id, { polygons, areaByClass }]) => {
      const byArea = [...areaByClass].sort((a, b) => b[1] - a[1]);
      return {
        type: 'Feature',
        properties: {
          parkId: id,
          name: parkName(id),
          // A few parks have parts in two classes; the larger one describes them.
          useClass: byArea[0]?.[0] ?? '',
          areaM2: Math.round(byArea.reduce((sum, [, area]) => sum + area, 0)),
        },
        geometry: { type: 'MultiPolygon', coordinates: polygons },
      };
    }),
  };
}

/**
 * Source names look like "837NÄSINPUISTO 2187-006": municipality code, name in
 * capitals, then a plan code in one of several styles.
 */
export function parkName(id: string): string | null {
  const name = id
    .replace(/^837/, '')
    .replace(/(^|\s+)\d{2,}[-_ ]\d+([-_ ]\d+)*$/, '')
    .trim();
  // "Nimi lausunnolla" means the name is still out for comment.
  if (name === '' || name.startsWith('NIMI LAUSUNNOLLA')) return null;
  return name
    .toLocaleLowerCase('fi')
    .replace(/(^|\s)\p{L}/gu, (start) => start.toLocaleUpperCase('fi'));
}

/** Six decimals is about 0.1 m, so that neighbouring parts still line up. */
function roundPosition(position: Position): Position {
  return position.map((value) => Math.round(value * 1e6) / 1e6);
}
