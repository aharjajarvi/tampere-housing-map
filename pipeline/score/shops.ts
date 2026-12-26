import { services } from '../../src/config';
import { distanceMetres, type LonLat } from '../../src/geo';
import { overpassQuery, parseOverpass, type OsmPlace } from '../osm';

export interface Shop {
  /** Null when the source has no name. */
  readonly name: string | null;
  readonly position: LonLat;
}

/** Tagged as grocery shops, but only for air passengers or for snacks. */
const NOT_GROCERIES = /duty free|kioski/i;

/** Grocery shops, mapped as points or as buildings. */
const shopQuery = overpassQuery('shop', ['supermarket', 'convenience']);
export const shopsUrl = `${services.overpassUrl}?${new URLSearchParams({ data: shopQuery })}`;
/** Also used for the services on the map. */
export const shopsFile = 'data/raw/osm_shops.json';

/** The grocery shops of an Overpass answer. None at all is an error. */
export function parseGroceries(body: unknown): OsmPlace[] {
  const shops = parseOverpass(body).filter(({ tags }) => !NOT_GROCERIES.test(nameOf(tags) ?? ''));
  if (shops.length === 0) throw new Error('Overpass returned no shops');
  return shops;
}

export function parseShops(body: unknown): Shop[] {
  return parseGroceries(body).map(({ tags, position }) => ({ name: nameOf(tags), position }));
}

function nameOf({ name, brand }: OsmPlace['tags']): string | null {
  return name ?? brand ?? null;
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
