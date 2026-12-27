import type { FeatureCollection, MultiLineString, Point } from 'geojson';

/** Places at a point, in the order they are listed. */
export const sportPlaceTypes = ['beach', 'swimmingHall', 'winterSwimming', 'outdoorGym'] as const;
/** Lines on the map. */
export const trackTypes = ['jogging', 'skiing'] as const;
export const sportTypes = [...sportPlaceTypes, ...trackTypes] as const;
export type TrackType = (typeof trackTypes)[number];
export type SportType = (typeof sportTypes)[number];

export const facilities = ['toilet', 'changingRoom', 'sauna'] as const;
export type Facility = (typeof facilities)[number];

/** One place or track of `sports/places.geojson`, built by the pipeline. */
export interface SportProperties {
  readonly id: number;
  readonly type: SportType;
  readonly name: string | null;
  readonly address: string | null;
  /** Its own web page, always http or https. */
  readonly url: string | null;
  /** Those known to be there. Others can be, too. */
  readonly facilities: readonly Facility[];
  /** Of a track, when known. */
  readonly lengthKm: number | null;
  readonly litKm: number | null;
}

export type SportCollection = FeatureCollection<Point | MultiLineString, SportProperties>;
