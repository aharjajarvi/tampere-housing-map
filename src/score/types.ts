/** One entry of data/processed/score/cells.json, shared with the pipeline. */
export interface ScoreCell {
  /** H3 index at the resolution of the travel-time grid. */
  readonly cell: string;
  readonly postalCode: string;
  /** Part of the hexagon covered by homes and their yards, from 0 to 1. */
  readonly residentialShare: number;
}
