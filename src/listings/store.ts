import { MAX_NOTE_LENGTH, ratings, type Ad, type Listing } from './types';

/** Saved homes, without any that are damaged. Null for something else. */
export function parseListings(saved: unknown): Listing[] | null {
  if (!Array.isArray(saved)) return null;
  const listings = saved.map(upgrade).filter(isListing);
  // Homes are told apart by id.
  return [...new Map(listings.map((listing) => [listing.id, listing])).values()];
}

export interface Merged {
  readonly listings: readonly Listing[];
  readonly added: number;
  /** Homes that were there already. */
  readonly known: number;
}

/**
 * Adds ads to the saved homes. An ad with the same link is the same home, and its details
 * are updated. Otherwise only an ad that is alike is: two flats of one building that differ
 * in rent, on two pages, must not become one.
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
    const index = listings.findIndex((listing) => isSameHome(listing, ad));
    const old = listings[index];
    if (old) {
      listings[index] = { ...combine(old, ad), lastSeen: today };
      seen.add(old.id);
      continue;
    }
    const id = crypto.randomUUID();
    const dates = { firstSeen: today, lastSeen: today };
    const unknown = { position: null, accuracy: null, rating: null, note: '' };
    listings.push({ ...ad, id, source, ...unknown, ...dates });
    added++;
  }
  return { listings, added, known: seen.size };
}

export function isSameHome(a: Ad, b: Ad): boolean {
  return isSameSite(a.url, b.url) ? a.url === b.url : isAlike(a, b);
}

function isSameSite(a: string | null, b: string | null): boolean {
  return a !== null && b !== null && new URL(a).host === new URL(b).host;
}

/** Sites round rents, leave out details, and name districts differently. */
function isAlike(a: Ad, b: Ad): boolean {
  const isRound = (price: number | null) => price === null || Number.isInteger(price);
  const isSamePrice =
    a.priceEur === b.priceEur ||
    ((isRound(a.priceEur) || isRound(b.priceEur)) &&
      Math.round(a.priceEur ?? NaN) === Math.round(b.priceEur ?? NaN));
  const layouts = [a.layout, b.layout].map((layout) => layout.toLowerCase());
  return (
    a.kind === b.kind &&
    addressKey(a.address) === addressKey(b.address) &&
    a.areaM2 === b.areaM2 &&
    isSamePrice &&
    (layouts.includes('') || layouts[0] === layouts[1]) &&
    isSameFloor(a.floor, b.floor)
  );
}

/** One site may write "4" where another writes "4/5". */
function isSameFloor(a: string | null, b: string | null): boolean {
  if (a === null || b === null || a === b) return true;
  return !(a.includes('/') && b.includes('/')) && parseInt(a, 10) === parseInt(b, 10);
}

/** Street, number and municipality: "Petäjässuonkatu 4A, Atala, Tampere" is the same as "4 A". */
export function addressKey(address: string): string {
  const parts = address.toLowerCase().split(',');
  const street = (parts[0] ?? '').replace(/(\d)\s*(\p{L})/gu, '$1 $2').trim();
  return `${street},${(parts.at(-1) ?? '').trim()}`;
}

/** The ad's details, and the saved ones where it has none or knows less exactly. */
export function combine(old: Listing, ad: Ad): Listing {
  const isMoved = addressKey(old.address) !== addressKey(ad.address);
  const isRounded =
    old.priceEur !== null && ad.priceEur !== null && ad.priceEur === Math.round(old.priceEur);
  const knowsFloors = !!old.floor?.includes('/') && isSameFloor(old.floor, ad.floor);
  return {
    ...old,
    ...(isMoved ? { address: ad.address, position: null, accuracy: null } : {}),
    priceEur: isRounded ? old.priceEur : (ad.priceEur ?? old.priceEur),
    areaM2: ad.areaM2 ?? old.areaM2,
    rooms: ad.rooms ?? old.rooms,
    layout: ad.layout || old.layout,
    floor: knowsFloors ? old.floor : (ad.floor ?? old.floor),
    housingType: ad.housingType === 'other' ? old.housingType : ad.housingType,
    buildYear: ad.buildYear ?? old.buildYear,
    available: ad.available ?? old.available,
    url: old.url ?? ad.url,
  };
}

/** Fills in what earlier versions did not save. A damaged rating or note does not lose the home. */
function upgrade(saved: unknown): unknown {
  if (typeof saved !== 'object' || saved === null) return saved;
  const { rating, note } = saved as Partial<Record<keyof Listing, unknown>>;
  return {
    ...saved,
    // Saved before there were floors and several sites.
    ...('floor' in saved ? {} : { floor: null, source: 'vuokraovi' }),
    rating: ratings.find((known) => known === rating) ?? null,
    note: typeof note === 'string' ? note.slice(0, MAX_NOTE_LENGTH) : '',
  };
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
    [home.available, home.floor].every((part) => part === null || isText(part)) &&
    // It becomes a link, so nothing but a web address will do.
    (home.url === null || (typeof home.url === 'string' && /^https:\/\//.test(home.url))) &&
    (home.position === null ||
      (Array.isArray(home.position) &&
        home.position.length === 2 &&
        home.position.every((part) => Number.isFinite(part)) &&
        isText(home.accuracy)))
  );
}
