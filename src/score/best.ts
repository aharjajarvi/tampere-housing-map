export interface Ranked {
  readonly cell: string;
  readonly postalCode: string;
  readonly score: number;
}

/** The postal areas with the highest scores, each by its best place. */
export function bestAreas<T extends Ranked>(places: readonly T[], count: number): T[] {
  const best = new Map<string, T>();
  for (const place of places) {
    const other = best.get(place.postalCode);
    if (!other || compare(place, other) < 0) best.set(place.postalCode, place);
  }
  return [...best.values()].sort(compare).slice(0, count);
}

/** Equal scores are common; the cell id keeps their order from changing. */
function compare(a: Ranked, b: Ranked): number {
  return b.score - a.score || (a.cell < b.cell ? -1 : 1);
}
