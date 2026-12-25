/** Shapes of the files in data/processed/transit/, shared with the pipeline. */
import type { FeatureCollection, LineString, Point } from 'geojson';

export type TransitMode = 'tram' | 'bus' | 'train';

export interface LineProperties {
  readonly routeId: string;
  readonly shortName: string;
  readonly longName: string;
  readonly mode: TransitMode;
  /** The feed's own colour, as `#rrggbb`, or null. */
  readonly color: string | null;
}

export interface StopProperties {
  readonly stopId: string;
  readonly code: string;
  readonly name: string;
  /** Nysse fare zone, or null for train stations. */
  readonly zone: string | null;
  readonly modes: readonly TransitMode[];
  /** `routeId` of every line with a trip that calls here, in line-number order. */
  readonly lines: readonly string[];
}

/** One feature per line and shape, and for Nysse lines per direction. */
export type LineCollection = FeatureCollection<LineString, LineProperties>;
export type StopCollection = FeatureCollection<Point, StopProperties>;

export interface TransitMeta {
  /** First and last date with any departures, as YYYY-MM-DD. */
  readonly validFrom: string;
  readonly validTo: string;
  /** When the feed was published, in UTC, if the server told. */
  readonly feedTimestamp: string | null;
}
