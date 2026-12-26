/** Shapes of the files in data/processed/green/, shared with the pipeline. */
import type { FeatureCollection, MultiPolygon } from 'geojson';

export interface ParkProperties {
  readonly parkId: string;
  /** Null when the source has only a code, or a name still being decided. */
  readonly name: string | null;
  /** The city's use class, in Finnish and upper case as in the source. */
  readonly useClass: string;
  readonly areaM2: number;
}

/** One feature per park; the source splits parks into maintenance parts. */
export type ParkCollection = FeatureCollection<MultiPolygon, ParkProperties>;

/**
 * shares.json: by H3 cell, whole per cent of its land that is forest, park, meadow, heath, rock or
 * open bog. Hexagons that are nearly all water are left out.
 */
export type GreenShares = Readonly<Record<string, number>>;
