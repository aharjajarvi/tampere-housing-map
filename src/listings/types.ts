import type { LonLat } from '../geo';

export const housingTypes = ['flat', 'terraced', 'semi-detached', 'detached', 'other'] as const;
export type HousingType = (typeof housingTypes)[number];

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
export const accuracies = ['building', 'street', 'user'] as const;
export type Accuracy = (typeof accuracies)[number];

export const ratings = ['yes', 'maybe', 'no'] as const;
/** What the user thinks of a home. It does not change the score. */
export type Rating = (typeof ratings)[number];

export const MAX_NOTE_LENGTH = 2000;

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
  /** Null until the user gives one. */
  readonly rating: Rating | null;
  /** The user's own words; empty when there are none. */
  readonly note: string;
}

/** Turns what the user gives into ads. Each way in is one of these. */
export interface AdReader {
  readonly id: string;
  /** Empty when nothing in the text looks like an ad. */
  read(text: string, html: string): Ad[];
}
