import { studyArea } from '../../src/config';
import { distanceMetres, type LonLat } from '../../src/geo';

export interface Shop {
  /** Null when the source has no name. */
  readonly name: string | null;
  readonly position: LonLat;
}

/** Tagged as grocery shops, but only for air passengers or for snacks. */
const NOT_GROCERIES = /duty free|kioski/i;

const [west, south, east, north] = studyArea.bounds;

/** Overpass query for grocery shops, mapped as points or as buildings. */
export const shopQuery = `[out:json][timeout:60];nwr["shop"~"^(supermarket|convenience)$"](${south},${west},${north},${east});out center tags;`;

/** Reads an Overpass answer. An empty or cut-off one is an error, not a region without shops. */
export function parseShops(body: unknown): Shop[] {
  const { elements, remark } = body as { elements?: unknown; remark?: unknown };
  if (remark !== undefined) throw new Error(`Overpass: ${String(remark)}`);
  if (!Array.isArray(elements)) throw new Error('Unexpected answer from Overpass');
  const shops = elements.flatMap((element: OverpassElement): Shop[] => {
    const { lon, lat } = element.center ?? element;
    if (typeof lon !== 'number' || typeof lat !== 'number') return [];
    const name = element.tags?.name ?? element.tags?.brand ?? null;
    if (name !== null && NOT_GROCERIES.test(name)) return [];
    return [{ name, position: [lon, lat] }];
  });
  if (shops.length === 0) throw new Error('Overpass returned no shops');
  return shops;
}

interface OverpassElement {
  readonly lon?: number;
  readonly lat?: number;
  /** Instead of the above, for buildings. */
  readonly center?: { readonly lon: number; readonly lat: number };
  readonly tags?: { readonly name?: string; readonly brand?: string };
}

export function nearestShop(shops: readonly Shop[], position: LonLat): Shop & { metres: number } {
  let nearest: (Shop & { metres: number }) | undefined;
  for (const shop of shops) {
    const metres = distanceMetres(position, shop.position);
    if (!nearest || metres < nearest.metres) nearest = { ...shop, metres };
  }
  if (!nearest) throw new Error('No shops');
  return nearest;
}
