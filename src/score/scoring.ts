/**
 * How one criterion counts. Lower values are better, unless the ideal value is above the
 * unacceptable one.
 */
export interface CriterionSettings {
  /** Off means the criterion is ignored altogether. */
  readonly enabled: boolean;
  readonly weight: number;
  /** Values this good or better get full points. */
  readonly ideal: number;
  /** Values this bad or worse get none. */
  readonly unacceptable: number;
  /** Leave out places beyond `unacceptable`, however good they are otherwise. */
  readonly ruleOut: boolean;
}

/** A criterion with its value at one place; null when not known. */
export interface Assessed {
  readonly id: string;
  readonly settings: CriterionSettings;
  readonly value: number | null;
}

/** What one criterion gave one place. */
export interface Part {
  readonly id: string;
  readonly value: number | null;
  /** From 0 to 100; null without a value. */
  readonly points: number | null;
  /** This criterion alone rules the place out. */
  readonly rulesOut: boolean;
}

export type Score = { readonly parts: readonly Part[] } & (
  | { readonly status: 'scored'; readonly score: number }
  /** A value is missing. */
  | { readonly status: 'incomplete' }
  | { readonly status: 'ruled-out' }
);

function isBeyond(
  value: number,
  { ideal, unacceptable }: Pick<CriterionSettings, 'ideal' | 'unacceptable'>,
): boolean {
  return ideal < unacceptable ? value > unacceptable : value < unacceptable;
}

/** Points from 0 to 100, falling evenly from the ideal value to the unacceptable one. */
export function pointsFor(
  value: number,
  { ideal, unacceptable }: Pick<CriterionSettings, 'ideal' | 'unacceptable'>,
): number {
  if (value === Infinity) return 0;
  return 100 * Math.min(1, Math.max(0, (unacceptable - value) / (unacceptable - ideal)));
}

/**
 * The weighted average of points (spec section 6.7). Null when no criterion is on.
 * A place beyond a limit is ruled out whether or not its other values are known.
 */
export function scorePlace(criteria: readonly Assessed[]): Score | null {
  const used = criteria.filter(({ settings }) => settings.enabled && settings.weight > 0);
  if (used.length === 0) return null;
  const parts: Part[] = used.map(({ id, settings, value }) => ({
    id,
    value,
    points: value === null ? null : pointsFor(value, settings),
    rulesOut: settings.ruleOut && value !== null && isBeyond(value, settings),
  }));
  if (parts.some(({ rulesOut }) => rulesOut)) return { status: 'ruled-out', parts };
  let sum = 0;
  let weights = 0;
  for (const [index, { points }] of parts.entries()) {
    if (points === null) return { status: 'incomplete', parts };
    const weight = used[index]?.settings.weight ?? 0;
    sum += weight * points;
    weights += weight;
  }
  return { status: 'scored', score: sum / weights, parts };
}
