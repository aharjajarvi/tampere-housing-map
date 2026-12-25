import { prices } from '../config';
import { quantileScale, type ColorScale } from '../quantiles';
import type { Measure } from './measures';
import type { DwellingType } from './types';

/**
 * Splits the newest prices of a dwelling type into classes with about as many
 * areas each, so that differences between areas show even where prices are close.
 * Earlier periods use the same limits, so a colour keeps its meaning over time.
 * Colours are lightest for the lowest prices.
 */
export function colorScale({ table, breakStep }: Measure, type: DwellingType): ColorScale {
  const values = Object.values(table.areas)
    .map((series) => series[type]?.price.at(-1) ?? null)
    .filter((price) => price !== null);
  return quantileScale(values, prices.colors, breakStep);
}
