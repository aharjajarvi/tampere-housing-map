import type { Ad, Listing } from './types';

const KEY = 'listings';

/** Kept in this browser only. False when the browser refused to save. */
export function saveListings(
  storage: Pick<Storage, 'setItem'>,
  listings: readonly Listing[],
): boolean {
  try {
    storage.setItem(KEY, JSON.stringify(listings));
    return true;
  } catch (error) {
    console.warn('Homes were not saved', error);
    return false;
  }
}

/** Saved homes, without any that are damaged. */
export function loadListings(storage: Pick<Storage, 'getItem'>): Listing[] {
  try {
    const saved: unknown = JSON.parse(storage.getItem(KEY) ?? '[]');
    return Array.isArray(saved) ? saved.filter(isListing) : [];
  } catch {
    return [];
  }
}

export interface Merged {
  readonly listings: readonly Listing[];
  readonly added: number;
  /** Homes that were there already. */
  readonly known: number;
}

/**
 * Adds ads to the saved homes. An ad with the same link is the same home, and its details
 * are updated. Without links only an ad with the same address, size, layout and price is:
 * otherwise two flats alike in one building, on two pages, would become one.
 */
export function mergeAds(
  saved: readonly Listing[],
  ads: readonly Ad[],
  { source, today }: { readonly source: string; readonly today: string },
): Merged {
  const listings = [...saved];
  let added = 0;
  const seen = new Set<string>();
  for (const ad of ads) {
    const index = listings.findIndex((listing) =>
      listing.url !== null && ad.url !== null ? listing.url === ad.url : isAlike(listing, ad),
    );
    const old = listings[index];
    if (old) {
      const url = ad.url ?? old.url;
      const isMoved = old.address !== ad.address;
      const place = isMoved ? { position: null, accuracy: null } : {};
      listings[index] = { ...old, ...ad, ...place, url, lastSeen: today };
      seen.add(old.id);
      continue;
    }
    const id = crypto.randomUUID();
    const dates = { firstSeen: today, lastSeen: today };
    listings.push({ ...ad, id, source, position: null, accuracy: null, ...dates });
    added++;
  }
  return { listings, added, known: seen.size };
}

function isAlike(a: Ad, b: Ad): boolean {
  return (
    a.kind === b.kind &&
    a.address.toLowerCase() === b.address.toLowerCase() &&
    a.areaM2 === b.areaM2 &&
    a.layout.toLowerCase() === b.layout.toLowerCase() &&
    a.priceEur === b.priceEur
  );
}

function isListing(value: unknown): value is Listing {
  if (typeof value !== 'object' || value === null) return false;
  const home = value as Record<keyof Listing, unknown>;
  const isText = (part: unknown) => typeof part === 'string';
  const isNumber = (part: unknown) => part === null || Number.isFinite(part);
  return (
    [home.id, home.source, home.address, home.layout, home.housingType].every(isText) &&
    [home.firstSeen, home.lastSeen].every(isText) &&
    (home.kind === 'sale' || home.kind === 'rent') &&
    [home.priceEur, home.areaM2, home.rooms, home.buildYear].every(isNumber) &&
    (home.available === null || isText(home.available)) &&
    // It becomes a link, so nothing but a web address will do.
    (home.url === null || (typeof home.url === 'string' && /^https:\/\//.test(home.url))) &&
    (home.position === null ||
      (Array.isArray(home.position) &&
        home.position.length === 2 &&
        home.position.every((part) => Number.isFinite(part)) &&
        isText(home.accuracy)))
  );
}
