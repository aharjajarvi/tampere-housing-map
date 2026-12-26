import type { ExpressionSpecification } from 'maplibre-gl';
import { coverage } from '../config';

/** Fill colour of a cell, from its `seconds` property. The whole scale is used up to the limit. */
export function gradientColor(maxMinutes: number): ExpressionSpecification {
  const { gradient } = coverage;
  const stops = gradient.flatMap((color, index) => [
    (index / (gradient.length - 1)) * maxMinutes * 60,
    color,
  ]);
  return ['interpolate', ['linear'], ['get', 'seconds'], ...stops] as ExpressionSpecification;
}

/** The same scale from left to right, for the legend. */
export function gradientCss(): string {
  return `linear-gradient(to right, ${coverage.gradient.join(', ')})`;
}

/** Minutes to mark along the scale: both ends, and round values between. */
export function gradientTicks(maxMinutes: number): number[] {
  const step = maxMinutes <= 15 ? 5 : maxMinutes <= 30 ? 10 : 15;
  const ticks = [];
  // A value close to the end would run into its label.
  for (let tick = 0; tick <= maxMinutes - step * 0.6; tick += step) ticks.push(tick);
  return [...ticks, maxMinutes];
}
