import type { ScoredHome } from '../score';
import { rankRanges, ranksOf, type RankRange } from '../score/stability';
import { strings } from '../strings';
import { formatDate } from '../time';
import type { Ad, Listing } from './types';

export interface RankedHome {
  readonly listing: Listing;
  /** Null when there is no position, or nothing to score it by. */
  readonly home: ScoredHome | null;
  /** From 1; null without a score, or when rated "no". Equal scores share a rank. */
  readonly rank: number | null;
  /** Ranks when one weight is moved a step; null without a rank, or with one criterion only. */
  readonly range: RankRange | null;
}

/**
 * Best first; then those without a score, in the order they were added; last those rated
 * "no", which have no rank, so that the others move up.
 */
export function rankHomes(
  listings: readonly Listing[],
  score: (listing: Listing) => ScoredHome | null,
): RankedHome[] {
  const all = listings.map((listing) => ({ listing, home: score(listing) }));
  const points = ({ home }: (typeof all)[number]) =>
    home?.scored.result.status === 'scored' ? home.scored.result.score : null;
  const isOut = ({ listing }: (typeof all)[number]) => listing.rating === 'no';
  const sorted = all.toSorted(
    (a, b) => Number(isOut(a)) - Number(isOut(b)) || (points(b) ?? -1) - (points(a) ?? -1),
  );
  const ranks = ranksOf(sorted.map((entry) => (isOut(entry) ? null : points(entry))));
  // The criteria are the same for all homes, but for the price each is compared with.
  const criteria = sorted.find(({ home }) => home)?.home?.criteria ?? [];
  const ranges = rankRanges(
    sorted.map((entry) => (entry.home && !isOut(entry) ? entry.home.scored.result : null)),
    criteria,
  );
  return sorted.map((entry, index) => ({
    ...entry,
    rank: ranks[index] ?? null,
    range: ranges[index] ?? null,
  }));
}

/** For example "2 (1–4)"; null without a rank. */
export function describeRank({ rank, range }: RankedHome): string | null {
  if (rank === null) return null;
  return range ? strings.rankAndRange(rank, range.from, range.to) : String(rank);
}

/** Homes at the same spot share a marker; each group keeps the order of the ranking. */
export function groupByPosition(homes: readonly RankedHome[]): RankedHome[][] {
  const groups = new Map<string, RankedHome[]>();
  for (const home of homes) {
    const { position } = home.listing;
    if (!position) continue;
    const key = position.map((part) => part.toFixed(5)).join();
    groups.set(key, [...(groups.get(key) ?? []), home]);
  }
  return [...groups.values()];
}

/**
 * Homes on sale for less per square metre than this are taken for right-of-occupancy homes
 * (asumisoikeus). Their ads tell only the payment for moving in, about 15 % of the home's
 * value, and seldom say so. Flats and terraced homes on sale cost more in the region.
 */
const OCCUPANCY_BELOW = 800;

export function isRightOfOccupancy({ kind, priceEur, areaM2, housingType }: Ad): boolean {
  return (
    kind === 'sale' &&
    priceEur !== null &&
    !!areaM2 &&
    priceEur / areaM2 < OCCUPANCY_BELOW &&
    housingType !== 'detached' &&
    housingType !== 'other'
  );
}

/** Euros per square metre; null when not known, or when the payment does not buy the home. */
export function pricePerM2(ad: Ad): number | null {
  const { priceEur, areaM2 } = ad;
  return priceEur === null || !areaM2 || isRightOfOccupancy(ad) ? null : priceEur / areaM2;
}

/** For example "845 €/month · 57.5 m²". */
export function describePrice({ kind, priceEur, areaM2 }: Ad): string {
  return [
    priceEur === null
      ? strings.unknown
      : kind === 'sale'
        ? strings.euros(priceEur)
        : strings.eurosAMonth(priceEur),
    ...(areaM2 === null ? [] : [strings.squareMetres(areaM2)]),
  ].join(' · ');
}

/** For example "845 €/month · 57.5 m² · 14.70 €/m² · 2h + k + s · built 1963 · free 1 Feb 2027". */
export function describeHome(listing: Listing, isShort = false): string {
  const { kind, layout, floor, buildYear, available } = listing;
  const perM2 = pricePerM2(listing);
  const parts = [
    describePrice(listing),
    ...(perM2 === null
      ? []
      : [kind === 'sale' ? strings.salePriceValue(Math.round(perM2)) : strings.briefRent(perM2)]),
    ...(isRightOfOccupancy(listing) ? [strings.rightOfOccupancy] : []),
    ...(isShort || layout === '' ? [] : [layout]),
    ...(floor === null || isShort ? [] : [strings.onFloor(floor)]),
    ...(buildYear === null || isShort ? [] : [strings.builtIn(buildYear)]),
    ...(available === null || isShort
      ? []
      : [available === 'now' ? strings.freeNow : strings.freeFrom(formatDate(available))]),
  ];
  return parts.join(' · ');
}
