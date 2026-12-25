import type { ExpressionSpecification } from 'maplibre-gl';
import { coverage } from '../config';

export interface Band {
  readonly fromMinutes: number;
  readonly toMinutes: number;
  readonly color: string;
}

/** The bands inside a travel-time limit, nearest first. The last may be cut short. */
export function bandsWithin(maxMinutes: number): Band[] {
  const { bandMinutes, bandColors } = coverage;
  return bandColors
    .map((color, index) => ({
      fromMinutes: index * bandMinutes,
      toMinutes: Math.min((index + 1) * bandMinutes, maxMinutes),
      color,
    }))
    .filter((band) => band.fromMinutes < maxMinutes);
}

/** Fill colour of a cell, from its `seconds` property. */
export function bandColor(): ExpressionSpecification {
  const [first, ...rest] = bandsWithin(coverage.maxTravelTimeSec / 60);
  if (!first) throw new Error('No bands are configured');
  // A band includes its upper limit, so the next one starts a second later.
  const steps = rest.flatMap((band) => [band.fromMinutes * 60 + 1, band.color]);
  return ['step', ['get', 'seconds'], first.color, ...steps] as ExpressionSpecification;
}
