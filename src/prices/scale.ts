import { prices } from '../config';
import type { Measure } from './measures';
import type { DwellingType } from './types';

export interface ColorScale {
  /** Lower limits of every class except the first. */
  readonly breaks: readonly number[];
  /** One more than there are breaks, lightest for the lowest prices. */
  readonly colors: readonly string[];
}

/**
 * Splits the newest prices of a dwelling type into classes with about as many
 * areas each, so that differences between areas show even where prices are close.
 * Earlier periods use the same limits, so a colour keeps its meaning over time.
 */
export function colorScale({ table, breakStep }: Measure, type: DwellingType): ColorScale {
  const values = Object.values(table.areas)
    .map((series) => series[type]?.price.at(-1) ?? null)
    .filter((price) => price !== null)
    .sort((a, b) => a - b);
  const breaks = new Set<number>();
  const classes = prices.colors.length;
  for (let i = 1; i < classes; i++) {
    // Rounding may merge limits, or put one below every price, where it is useless.
    const limit = Math.round(quantile(values, i / classes) / breakStep) * breakStep;
    if (limit > (values[0] ?? 0)) breaks.add(limit);
  }
  // With fewer classes, use colours from the whole range.
  const colors = Array.from({ length: breaks.size + 1 }, (_, i) => {
    const position = breaks.size === 0 ? 0.5 : i / breaks.size;
    return prices.colors[Math.round(position * (classes - 1))] ?? prices.colors[0];
  });
  return { breaks: [...breaks], colors };
}

/** A class includes its lower limit. */
export function colorOf(price: number, { breaks, colors }: ColorScale): string | undefined {
  return colors[breaks.filter((limit) => price >= limit).length];
}

function quantile(sorted: readonly number[], fraction: number): number {
  const position = (sorted.length - 1) * fraction;
  const below = sorted[Math.floor(position)] ?? 0;
  const above = sorted[Math.ceil(position)] ?? below;
  return below + (above - below) * (position - Math.floor(position));
}
