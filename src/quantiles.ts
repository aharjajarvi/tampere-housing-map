/** The value below which this share of the sorted values lies, between neighbours if needed. */
export function quantile(sorted: readonly number[], fraction: number): number {
  const position = (sorted.length - 1) * fraction;
  const below = sorted[Math.floor(position)] ?? 0;
  const above = sorted[Math.ceil(position)] ?? below;
  return below + (above - below) * (position - Math.floor(position));
}

export interface ColorScale {
  /** Lower limits of every class except the first. */
  readonly breaks: readonly number[];
  /** One more than there are breaks, in the order given. */
  readonly colors: readonly string[];
}

/**
 * Splits values into classes, with limits rounded to `step`. `shares` are the parts
 * of the values below each limit, one fewer than the colours; by default, every
 * class gets about as many values.
 */
export function quantileScale(
  values: readonly number[],
  colors: readonly string[],
  step: number,
  shares = colors.slice(1).map((_, i) => (i + 1) / colors.length),
): ColorScale {
  const sorted = values.toSorted((a, b) => a - b);
  const breaks = new Set<number>();
  for (const share of shares) {
    // Rounding may merge limits, or put one below every value, where it is useless.
    const limit = Math.round(quantile(sorted, share) / step) * step;
    if (limit > (sorted[0] ?? 0)) breaks.add(limit);
  }
  // With fewer classes, use colours from the whole range.
  const used = Array.from({ length: breaks.size + 1 }, (_, i) => {
    const position = breaks.size === 0 ? 0.5 : i / breaks.size;
    return colors[Math.round(position * (colors.length - 1))] ?? '';
  });
  return { breaks: [...breaks], colors: used };
}

/** A class includes its lower limit. */
export function colorOf(value: number, { breaks, colors }: ColorScale): string | undefined {
  return colors[breaks.filter((limit) => value >= limit).length];
}
