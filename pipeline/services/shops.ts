import { services } from '../../src/config';
import { overpassQuery, parseOverpass, type OsmPlace } from '../osm';

/** Tagged as grocery shops, but only for air passengers or for snacks. */
const NOT_GROCERIES = /duty free|kioski/i;

/** Grocery shops, mapped as points or as buildings. */
const shopQuery = overpassQuery('shop', ['supermarket', 'convenience']);
export const shopsUrl = `${services.overpassUrl}?${new URLSearchParams({ data: shopQuery })}`;
export const shopsFile = 'data/raw/osm_shops.json';

/** The grocery shops of an Overpass answer. None at all is an error. */
export function parseGroceries(body: unknown): OsmPlace[] {
  const shops = parseOverpass(body).filter(
    ({ tags: { name, brand } }) => !NOT_GROCERIES.test(name ?? brand ?? ''),
  );
  if (shops.length === 0) throw new Error('Overpass returned no shops');
  return shops;
}
