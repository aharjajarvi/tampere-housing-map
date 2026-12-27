import type { Nature } from './settings';
import { scoredServices, type NearestService, type ScoreCell, type ScoredService } from './types';

/** What walks along streets are worked out to. */
export type WalkTarget = Nature | ScoredService;

/**
 * Shape of data/processed/score/walks.json, shared with the pipeline: walks along streets from
 * the residential hexagons to the nearest of each thing (spec section 6.7).
 */
export interface NearbyWalks {
  /** Tells whether the file still matches the data it was made from. */
  readonly madeFrom: string;
  readonly cells: readonly string[];
  /**
   * In the order of `cells`. Null where the estimate has to do. What the score has learnt to
   * count since the file was made is missing.
   */
  readonly metres: Readonly<Partial<Record<WalkTarget, readonly (number | null)[]>>>;
  /** The nearest service along streets, as index in `names`. Null when it has no name. */
  readonly services: Readonly<Partial<Record<ScoredService, readonly (number | null)[]>>>;
  readonly names: readonly string[];
}

/** Puts walks along streets in place of the estimates, where they are known. */
export function withWalks(cells: readonly ScoreCell[], walks: NearbyWalks): ScoreCell[] {
  const indexes = new Map(walks.cells.map((cell, index) => [cell, index]));
  return cells.map((cell) => {
    const index = indexes.get(cell.cell);
    // A hexagon that is new since the walks were worked out.
    if (index === undefined) return cell;
    const metresTo = (target: WalkTarget) => walks.metres[target]?.[index] ?? null;
    const service = (type: ScoredService): NearestService => {
      const metres = metresTo(type);
      if (metres === null) return cell.services[type];
      return { metres, name: walks.names[walks.services[type]?.[index] ?? -1] ?? null };
    };
    return {
      ...cell,
      greenM: metresTo('green') ?? cell.greenM,
      forestM: metresTo('forest') ?? cell.forestM,
      lakeM: metresTo('lake') ?? cell.lakeM,
      services: Object.fromEntries(
        scoredServices.map((type) => [type, service(type)]),
      ) as unknown as ScoreCell['services'],
    };
  });
}
