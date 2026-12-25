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
  readonly groceryM: number;
  /** Null when the source has no name for it. */
  readonly groceryName: string | null;
}
