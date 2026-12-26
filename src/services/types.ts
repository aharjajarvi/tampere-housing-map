import type { FeatureCollection, Point } from 'geojson';

/** In the order they are listed. */
export const serviceTypes = [
  'grocery',
  'daycare',
  'school',
  'college',
  'health',
  'pharmacy',
] as const;
/** A `school` is for comprehensive education, a `college` for what comes after it. */
export type ServiceType = (typeof serviceTypes)[number];

/** One place of `services/places.geojson`, built by the pipeline. */
export interface ServiceProperties {
  readonly id: number;
  readonly type: ServiceType;
  readonly name: string | null;
  readonly address: string | null;
  /** Its own web page, always http or https. */
  readonly url: string | null;
  /** Of a comprehensive school, for example "1-6", when known. */
  readonly grades: string | null;
  /** Whether a daycare is known to have care in the evenings or by shifts. */
  readonly hasEveningCare: boolean;
}

export type ServiceCollection = FeatureCollection<Point, ServiceProperties>;
