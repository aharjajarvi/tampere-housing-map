import type { Listing } from './types';

/** What goes together: a position belongs to its address. */
const groups: readonly (readonly (keyof Listing)[])[] = [
  ['address', 'position', 'accuracy'],
  ...(
    [
      ...['kind', 'priceEur', 'areaM2', 'rooms', 'layout', 'floor', 'housingType', 'buildYear'],
      ...['available', 'url', 'rating', 'note', 'source', 'firstSeen', 'lastSeen'],
    ] as (keyof Listing)[]
  ).map((key) => [key]),
];

/**
 * Takes back the change from `before` to `after`, and leaves alone what has changed since.
 * Homes that were removed come back whole and in their place, those added go away.
 */
export function revert(
  before: readonly Listing[],
  after: readonly Listing[],
  now: readonly Listing[],
): Listing[] {
  const find = (homes: readonly Listing[], id: string) => homes.find((home) => home.id === id);
  const kept = now.flatMap((home) => {
    const [old, changed] = [find(before, home.id), find(after, home.id)];
    if (!changed) return [home];
    return old ? [restore(old, changed, home)] : [];
  });
  for (const [index, home] of before.entries()) {
    if (find(after, home.id) || find(kept, home.id)) continue;
    // After the nearest home that stood before it and is still there.
    const earlier = before.slice(0, index).findLast(({ id }) => find(kept, id));
    kept.splice(earlier ? kept.findIndex(({ id }) => id === earlier.id) + 1 : 0, 0, home);
  }
  return kept;
}

function restore(old: Listing, changed: Listing, now: Listing): Listing {
  const isSame = (a: Listing, b: Listing, key: keyof Listing) =>
    JSON.stringify(a[key]) === JSON.stringify(b[key]);
  const keys = groups.filter((group) => group.some((key) => !isSame(old, changed, key))).flat();
  return { ...now, ...Object.fromEntries(keys.map((key) => [key, old[key]])) };
}
