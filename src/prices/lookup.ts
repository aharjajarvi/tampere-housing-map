import type { Position } from 'geojson';
import type { LonLat } from '../geo';
import type { DwellingType, PostalAreaCollection, PostalAreaProperties, PriceTable } from './types';

export interface DatedPrice {
  readonly price: number;
  readonly count: number | null;
  readonly period: string;
}

export type LatestPrices = Partial<Record<DwellingType, DatedPrice>>;

/** The postal area that contains a position, or null outside the study area. */
export function areaAt(areas: PostalAreaCollection, position: LonLat): PostalAreaProperties | null {
  const hit = areas.features.find(({ geometry }) => {
    const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
    // Crossing an odd number of edges means inside; holes are extra rings.
    return polygons.some((rings) => rings.filter((ring) => isInside(ring, position)).length % 2);
  });
  return hit?.properties ?? null;
}

function isInside(ring: readonly Position[], [x, y]: LonLat): boolean {
  let inside = false;
  let [previousX = 0, previousY = 0] = ring.at(-1) ?? [];
  for (const [nextX = 0, nextY = 0] of ring) {
    if (
      nextY > y !== previousY > y &&
      x < ((previousX - nextX) * (y - nextY)) / (previousY - nextY) + nextX
    ) {
      inside = !inside;
    }
    [previousX, previousY] = [nextX, nextY];
  }
  return inside;
}

/** The newest published price of each dwelling type, which may be some periods old. */
export function latestPrices(
  { areas, areaOf, periods }: PriceTable,
  postalCode: string,
): LatestPrices {
  const areaId = areaOf ? areaOf[postalCode]?.id : postalCode;
  const latest: LatestPrices = {};
  for (const [type, series] of Object.entries(areas[areaId ?? ''] ?? {})) {
    const index = series.price.findLastIndex((price) => price !== null);
    const price = series.price[index];
    const period = periods[index];
    if (price == null || period === undefined) continue;
    latest[type as DwellingType] = { price, count: series.count[index] ?? null, period };
  }
  return latest;
}
