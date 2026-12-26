/** Services that the walk to can be scored; the names are those of the map layer. */
export const scoredServices = ['grocery', 'school', 'daycare', 'health', 'pharmacy'] as const;
export type ScoredService = (typeof scoredServices)[number];

export interface NearestService {
  /** Of walking, estimated from a straight line. */
  readonly metres: number;
  /** Null when the source has no name for it. */
  readonly name: string | null;
}

/** One entry of data/processed/score/cells.json, shared with the pipeline. */
export interface ScoreCell {
  /** H3 index at the resolution of the travel-time grid. */
  readonly cell: string;
  readonly postalCode: string;
  /** Part of the hexagon covered by homes and their yards, from 0 to 1. */
  readonly residentialShare: number;
  /** Walking distances in metres, estimated from straight lines. Null when there is none. */
  readonly greenM: number | null;
  readonly forestM: number | null;
  readonly lakeM: number | null;
  readonly services: Readonly<Record<ScoredService, NearestService>>;
}
