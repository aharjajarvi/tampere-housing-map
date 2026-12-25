import type { LonLat } from '../geo';

export type HousingType = 'flat' | 'terraced' | 'semi-detached' | 'detached' | 'other';

/** A home as its ad describes it. */
export interface Ad {
  readonly kind: 'sale' | 'rent';
  /** Street and number, then the district if any, then the municipality. */
  readonly address: string;
  /** Sale price, or rent a month. */
  readonly priceEur: number | null;
  readonly areaM2: number | null;
  readonly rooms: number | null;
  /** As written in the ad, for example "2h + k + s"; empty when not given. */
  readonly layout: string;
  /** For example "2/5": second of five. */
  readonly floor: string | null;
  readonly housingType: HousingType;
  readonly buildYear: number | null;
  /** Date it comes free, YYYY-MM-DD, or "now". */
  readonly available: string | null;
  /** The ad itself. */
  readonly url: string | null;
}

/** How well the position is known: the building, its street only, or set by the user. */
export type Accuracy = 'building' | 'street' | 'user';

/** A saved home (spec section 6.4). */
export interface Listing extends Ad {
  /** Stable within the tool. */
  readonly id: string;
  /** What read it in. */
  readonly source: string;
  /** Null until found. */
  readonly position: LonLat | null;
  readonly accuracy: Accuracy | null;
  /** Days, YYYY-MM-DD. */
  readonly firstSeen: string;
  readonly lastSeen: string;
}

/** Turns what the user gives into ads. Each way in is one of these. */
export interface AdReader {
  readonly id: string;
  /** Empty when nothing in the text looks like an ad. */
  read(text: string, html: string): Ad[];
}
