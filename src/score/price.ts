import { prices, score } from '../config';
import type { PriceData } from '../prices';
import { latestPrices, type DatedPrice } from '../prices/lookup';
import type { DwellingType, PriceTable } from '../prices/types';
import { quantile } from '../quantiles';
import type { PriceKind, PriceLimits } from './settings';

/** Postal-code rents, although archived: current ones cannot tell most places apart. */
export function tableFor(kind: PriceKind, { sale, rent }: PriceData): PriceTable {
  return kind === 'sale' ? sale : rent.archived;
}

export function typesFor(kind: PriceKind): readonly DwellingType[] {
  return kind === 'sale' ? ['flat1', 'flat2', 'flat3', 'terraced'] : ['flat1', 'flat2', 'flat3'];
}

/** The newest price in a postal area, or null when there is none or it is too old. */
export function recentPrice(
  table: PriceTable,
  postalCode: string,
  type: DwellingType,
): DatedPrice | null {
  const latest = latestPrices(table, postalCode)[type];
  const newestYear = Number(table.periods.at(-1)?.slice(0, 4));
  const isRecent =
    latest && Number(latest.period.slice(0, 4)) > newestYear - score.maxPriceAgeYears;
  return isRecent ? latest : null;
}

/** Limits that spread the areas of the region well. */
export function startingLimits(kind: PriceKind, type: DwellingType, data: PriceData): PriceLimits {
  const table = tableFor(kind, data);
  const values = Object.keys(table.areas)
    .map((postalCode) => recentPrice(table, postalCode, type)?.price)
    .filter((price) => price !== undefined)
    .sort((a, b) => a - b);
  const step = kind === 'sale' ? prices.saleBreakStep : prices.rentBreakStep;
  const at = (fraction: number) => Math.round(quantile(values, fraction) / step) * step;
  const ideal = at(score.price.idealQuantile);
  return { ideal, unacceptable: Math.max(at(score.price.unacceptableQuantile), ideal + step) };
}
