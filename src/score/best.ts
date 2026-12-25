import { distanceMetres, type LonLat } from '../geo';

export interface Ranked {
  readonly cell: string;
  readonly position: LonLat;
  readonly score: number;
}

/** The highest scores, leaving out places close to a better one. */
export function bestPlaces<T extends Ranked>(
  places: readonly T[],
  count: number,
  spacingMetres: number,
): T[] {
  // Equal scores are common; the cell id keeps their order from changing.
  const sorted = places.toSorted((a, b) => b.score - a.score || (a.cell < b.cell ? -1 : 1));
  const best: T[] = [];
  for (const place of sorted) {
    if (best.length === count) break;
    if (best.every(({ position }) => distanceMetres(position, place.position) >= spacingMetres))
      best.push(place);
  }
  return best;
}
