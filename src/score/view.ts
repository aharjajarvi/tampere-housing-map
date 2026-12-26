import { cellToBoundary } from 'h3-js';
import type { FeatureCollection, Polygon } from 'geojson';
import { score as config } from '../config';
import type { LonLat } from '../geo';
import { colorOf, quantileScale, type ColorScale } from '../quantiles';
import { strings } from '../strings';
import type { Nature } from './settings';
import type { ScoreCell } from './types';
import { scorePlace, type CriterionSettings, type Part, type Score } from './scoring';

/** A residential hexagon, ready for the map. */
export interface Place {
  readonly cell: string;
  readonly position: LonLat;
  readonly postalCode: string;
  /** Its name. */
  readonly municipality: string;
  /** Walking distances to nature in metres; null when there is none in the study area. */
  readonly metres: Readonly<Record<Nature, number | null>>;
  /** The nearest service of each kind. */
  readonly services: ScoreCell['services'];
  /** For example "33720 Hervanta, Tampere". */
  readonly areaName: string;
}

/** A criterion with its wording and its value at any place. */
export interface Criterion {
  readonly id: string;
  readonly label: string;
  /** A label of a word or two, for the hover box. */
  readonly brief: string;
  readonly settings: CriterionSettings;
  valueAt(place: Place): number | null;
  /** The value with its unit, and anything else worth knowing about it. */
  describe(value: number | null, place: Place): string;
  /** The value with its unit only. */
  summarize(value: number | null, place: Place): string;
  /** What the value rests on, on a line of its own in the hover box. */
  footnote?(place: Place): string;
}

export interface ScoredPlace {
  readonly place: Place;
  readonly result: Score;
}

/** Null when no criterion is in use. */
export function assess(place: Place, criteria: readonly Criterion[]): Score | null {
  return scorePlace(
    criteria.map((criterion) => ({
      id: criterion.id,
      settings: criterion.settings,
      value: criterion.settings.enabled ? criterion.valueAt(place) : null,
    })),
  );
}

/** Null when no criterion is in use. */
export function scorePlaces(
  places: readonly Place[],
  criteria: readonly Criterion[],
): ReadonlyMap<string, ScoredPlace> | null {
  const scored = new Map<string, ScoredPlace>();
  for (const place of places) {
    const result = assess(place, criteria);
    if (!result) return null;
    scored.set(place.cell, { place, result });
  }
  return scored;
}

/** Limits between colours, from the places that have a score. */
export function scoreScale(scored: Iterable<ScoredPlace>): ColorScale | null {
  const scores = [...scored].flatMap(({ result }) =>
    result.status === 'scored' ? [result.score] : [],
  );
  return scores.length === 0
    ? null
    : quantileScale(scores, config.colors, 1, [...config.colorShares]);
}

export type ScoreShape = FeatureCollection<
  Polygon,
  { readonly cell: string; readonly status: Score['status']; readonly color?: string }
>;

export function toShapes(scored: Iterable<ScoredPlace>, scale: ColorScale | null): ScoreShape {
  return {
    type: 'FeatureCollection',
    features: [...scored].map(({ place: { cell }, result }) => {
      const color =
        result.status === 'ruled-out'
          ? config.ruledOutColor
          : result.status === 'scored' && scale
            ? colorOf(result.score, scale)
            : undefined;
      return {
        type: 'Feature',
        properties: { cell, status: result.status, ...(color === undefined ? {} : { color }) },
        geometry: { type: 'Polygon', coordinates: [cellToBoundary(cell, true)] },
      };
    }),
  };
}

/** The score, or why there is none. */
export function describeResult(result: Score): string {
  switch (result.status) {
    case 'scored':
      return strings.scoreValue(Math.round(result.score));
    case 'ruled-out':
      return strings.scoreRuledOut;
    case 'incomplete':
      return strings.scoreIncomplete;
  }
}

/** One criterion in words. */
export interface PartText {
  readonly label: string;
  readonly value: string;
  /** Empty when there is nothing to give points for. */
  readonly points: string;
}

/** One entry per criterion in use. */
export function describeParts(
  { place, result }: ScoredPlace,
  criteria: readonly Criterion[],
): PartText[] {
  return result.parts.flatMap((part) => {
    const criterion = criteria.find(({ id }) => id === part.id);
    if (!criterion) return [];
    const { label } = criterion;
    return [{ label, value: criterion.describe(part.value, place), points: points(part) }];
  });
}

function points({ points, rulesOut }: Part): string {
  if (rulesOut) return strings.beyondLimit;
  return points === null ? '' : strings.points(Math.round(points));
}
