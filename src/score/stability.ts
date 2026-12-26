import { score as config } from '../config';
import { distanceMetres } from '../geo';
import { bestPlaces, type Ranked } from './best';
import type { CriterionSettings, Score } from './scoring';

/** The weights of all criteria in use, with one of them moved a step. */
export interface WeightVariant {
  /** The criterion whose weight was moved. */
  readonly moved: string;
  readonly weights: ReadonlyMap<string, number>;
}

interface Weighted {
  readonly id: string;
  readonly settings: Pick<CriterionSettings, 'enabled' | 'weight'>;
}

/**
 * Every weight in use one step down and one step up, one at a time, as far as the slider
 * goes (spec section 6.7). None for a criterion alone: its weight changes nothing.
 */
export function weightVariants(criteria: readonly Weighted[]): WeightVariant[] {
  const used = criteria.filter(({ settings }) => settings.enabled && settings.weight > 0);
  if (used.length < 2) return [];
  const { min, max } = config.weights;
  return used.flatMap(({ id: moved, settings: { weight } }) =>
    [weight - 1, weight + 1]
      .filter((next) => next >= min && next <= max)
      .map((next) => ({
        moved,
        weights: new Map(
          used.map(({ id, settings }) => [id, id === moved ? next : settings.weight]),
        ),
      })),
  );
}

/** The score with other weights, from the points it has already. Null without a score. */
export function rescore(result: Score, { weights }: WeightVariant): number | null {
  if (result.status !== 'scored') return null;
  let sum = 0;
  let total = 0;
  for (const { id, points } of result.parts) {
    const weight = weights.get(id) ?? 0;
    sum += weight * (points ?? 0);
    total += weight;
  }
  return total === 0 ? null : sum / total;
}

/** A place on the map with what it was scored by. */
export interface Rescorable extends Ranked {
  readonly result: Score;
}

/**
 * For each of the best places, the criteria that move it off the list: with the weight a
 * step lower or higher, no best place is left within the spacing between them. Empty for a
 * place that stays every time. Null when there is nothing to try.
 */
export function unsettlingCriteria(
  places: readonly Rescorable[],
  best: readonly Ranked[],
  criteria: readonly Weighted[],
  count: number,
  spacingMetres: number,
): ReadonlyMap<string, readonly string[]> | null {
  const variants = weightVariants(criteria);
  if (variants.length === 0) return null;
  const found = new Map(best.map(({ cell }) => [cell, new Set<string>()]));
  for (const variant of variants) {
    const others = bestPlaces(
      places.map(({ cell, position, result }) => ({
        cell,
        position,
        score: rescore(result, variant) ?? 0,
      })),
      count,
      spacingMetres,
    );
    for (const { cell, position } of best)
      if (others.every((other) => distanceMetres(other.position, position) >= spacingMetres))
        found.get(cell)?.add(variant.moved);
  }
  return new Map([...found].map(([cell, ids]) => [cell, [...ids]]));
}

/** From 1; null without a score. Equal whole points, as shown, share a rank. */
export function ranksOf(scores: readonly (number | null)[]): (number | null)[] {
  const points = scores.map((score) => (score === null ? null : Math.round(score)));
  return points.map((own) =>
    own === null ? null : 1 + points.filter((other) => other !== null && other > own).length,
  );
}

export interface RankRange {
  readonly from: number;
  readonly to: number;
}

/** The best and worst rank of each with the present weights and with every variant. */
export function rankRanges(
  results: readonly (Score | null)[],
  criteria: readonly Weighted[],
): (RankRange | null)[] {
  const now = ranksOf(results.map((result) => (result?.status === 'scored' ? result.score : null)));
  const tries = weightVariants(criteria).map((variant) =>
    ranksOf(results.map((result) => result && rescore(result, variant))),
  );
  return now.map((rank, index) => {
    if (rank === null || tries.length === 0) return null;
    const ranks = [rank, ...tries.map((each) => each[index] ?? rank)];
    return { from: Math.min(...ranks), to: Math.max(...ranks) };
  });
}
