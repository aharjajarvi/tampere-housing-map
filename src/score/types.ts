import { sportTypes } from '../sports/types';

export const everydayServices = ['grocery', 'school', 'daycare', 'health', 'pharmacy'] as const;
/** What the walk to can be scored; the names are those of the map layers. */
export const scoredServices = [...everydayServices, ...sportTypes] as const;
export type ScoredService = (typeof scoredServices)[number];

export interface NearestService {
  /** Of walking; see `ScoreCell`. */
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
  /**
   * Walking distances in metres, here and in `services`. The file has estimates from straight
   * lines; `withWalks` puts walks along streets in their place. Null when there is none.
   */
  readonly greenM: number | null;
  readonly forestM: number | null;
  readonly lakeM: number | null;
  readonly services: Readonly<Record<ScoredService, NearestService>>;
}
