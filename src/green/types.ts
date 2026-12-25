/** Shape of data/processed/green/parks.geojson, shared with the pipeline. */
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
