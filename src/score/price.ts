import { prices, score } from '../config';
import type { PriceData } from '../prices';
import type { BuildingType, DwellingType, PriceSeries, PriceTable } from '../prices/types';
import { quantile } from '../quantiles';
import type { PriceKind, PriceLimits } from './settings';

/**
 * What a price rests on, best first: sales or tenancies of this kind in the postal area,
 * other dwelling types there, the municipality, or all areas with a price.
 */
export type PriceBasis = 'area' | 'types' | 'municipality' | 'region';

export interface ScorePrice {
  /** Euros per square metre: an average over `priceYears`. */
  readonly price: number;
  readonly basis: PriceBasis;
  /**
   * Sales over `priceYears`, or tenancies in a typical quarter, in the postal area itself.
   * Often known where the price is withheld. Null when none are on record.
   */
  readonly count: number | null;
}

interface Average {
  readonly price: number;
  readonly count: number;
}

/** Postal-code rents, although archived: current ones cannot tell most places apart. */
export function tableFor(kind: PriceKind, { sale, rent }: PriceData): PriceTable {
  return kind === 'sale' ? sale : rent.archived;
}

export function typesFor(kind: PriceKind): readonly DwellingType[] {
  return kind === 'sale' ? ['flat1', 'flat2', 'flat3', 'terraced'] : ['flat1', 'flat2', 'flat3'];
}

/** The first and last year that prices are averaged over. */
export function priceYears({ periods }: PriceTable): {
  readonly from: number;
  readonly to: number;
} {
  const to = yearOf(periods.at(-1) ?? '');
  return { from: to - score.priceYears + 1, to };
}

const yearOf = (period: string) => Number(period.slice(0, 4));

/** The average price of recent years, each sale or tenancy counting once per period. */
export function averagePrice(
  table: Pick<PriceTable, 'periods'>,
  series: PriceSeries | undefined,
): Average | null {
  const newest = yearOf(table.periods.at(-1) ?? '');
  let sum = 0;
  let count = 0;
  for (const [index, period] of table.periods.entries()) {
    const price = series?.price[index] ?? null;
    if (price === null || yearOf(period) <= newest - score.priceYears) continue;
    const weight = series?.count[index] ?? 1;
    sum += price * weight;
    count += weight;
  }
  return count === 0 ? null : { price: sum / count, count };
}

/** Counts of recent years: all of them, or for tenancies, which last, the average period. */
function recentCount(
  table: PriceTable,
  series: PriceSeries | undefined,
  kind: PriceKind,
): number | null {
  const { from } = priceYears(table);
  const counts = table.periods.flatMap((period, index) => {
    const count = series?.count[index] ?? null;
    return count === null || yearOf(period) < from ? [] : [count];
  });
  if (counts.length === 0) return null;
  const sum = counts.reduce((total, count) => total + count, 0);
  return kind === 'sale' ? sum : Math.round(sum / counts.length);
}

/**
 * Prices of one dwelling type for any postal area. Where Statistics Finland publishes none,
 * because there were too few sales, an estimate takes its place (spec section 6.7).
 */
export function priceLookup(
  kind: PriceKind,
  type: DwellingType,
  data: PriceData,
): (postalCode: string) => ScorePrice | null {
  const table = tableFor(kind, data);
  const step = kind === 'sale' ? prices.saleBreakStep : prices.rentBreakStep;
  const municipalities = new Map(
    data.areas.features.map(({ properties }) => [properties.postalCode, properties.municipality]),
  );
  const averages = new Map(
    Object.entries(table.areas).map(([code, area]) => [
      code,
      new Map(typesFor(kind).map((each) => [each, averagePrice(table, area[each])])),
    ]),
  );
  const own = (code: string, wanted = type) => averages.get(code)?.get(wanted) ?? null;
  const known = [...averages.keys()].flatMap((code) => {
    const average = own(code);
    return average ? [{ code, price: average.price }] : [];
  });

  // How prices of this type usually compare with another type in the same area.
  const others = typesFor(kind).flatMap((other) => {
    if (other === type) return [];
    const ratio = median(known.map(({ code, price }) => price / (own(code, other)?.price ?? NaN)));
    return ratio === null ? [] : [{ other, ratio }];
  });
  function fromTypes(code: string): number | null {
    let sum = 0;
    let count = 0;
    for (const { other, ratio } of others) {
      const average = own(code, other);
      if (!average) continue;
      sum += average.price * ratio * average.count;
      count += average.count;
    }
    return count === 0 ? null : sum / count;
  }

  // The table for municipalities also counts the sales withheld from smaller areas.
  const building: BuildingType = type === 'terraced' ? 'terraced' : 'flats';
  const municipalSources =
    kind === 'sale'
      ? ([building, building === 'flats' ? 'terraced' : 'flats'] as const).map((each) => {
          const priceIn = (name: string | undefined) =>
            averagePrice(data.municipalSale, data.municipalSale.areas[name ?? '']?.[each])?.price;
          const ratio = median(
            known.map(({ code, price }) => price / (priceIn(municipalities.get(code)) ?? NaN)),
          );
          return (name: string) => (priceIn(name) ?? NaN) * (ratio ?? NaN);
        })
      : [
          (name: string) =>
            mean(known.flatMap((k) => (municipalities.get(k.code) === name ? [k.price] : []))),
        ];
  function fromMunicipality(code: string): number | null {
    const name = municipalities.get(code);
    if (!name) return null;
    return municipalSources.map((source) => source(name)).find(Number.isFinite) ?? null;
  }
  const regional = median(known.map(({ price }) => price));

  const found = new Map<string, ScorePrice | null>();
  function find(code: string): ScorePrice | null {
    const average = own(code);
    const count = recentCount(table, table.areas[code]?.[type], kind);
    if (average) {
      const digits = kind === 'sale' ? 1 : 100;
      const price = Math.round(average.price * digits) / digits;
      return { price, basis: 'area', count };
    }
    const estimate = (price: number | null, basis: PriceBasis): ScorePrice | null =>
      // Rounded, not to look more exact than it is.
      price === null ? null : { price: Math.round(price / step) * step, basis, count };
    return (
      estimate(fromTypes(code), 'types') ??
      estimate(fromMunicipality(code), 'municipality') ??
      estimate(regional, 'region')
    );
  }
  return (code) => {
    let price = found.get(code);
    if (price === undefined) {
      price = find(code);
      found.set(code, price);
    }
    return price;
  };
}

/** Limits that spread the areas of the region well. */
export function startingLimits(kind: PriceKind, type: DwellingType, data: PriceData): PriceLimits {
  const table = tableFor(kind, data);
  const values = Object.values(table.areas)
    .map((area) => averagePrice(table, area[type])?.price)
    .filter((price) => price !== undefined)
    .sort((a, b) => a - b);
  const step = kind === 'sale' ? prices.saleBreakStep : prices.rentBreakStep;
  const at = (fraction: number) => Math.round(quantile(values, fraction) / step) * step;
  const ideal = at(score.price.idealQuantile);
  return { ideal, unacceptable: Math.max(at(score.price.unacceptableQuantile), ideal + step) };
}

/** Of the numbers in `values`; null when there are none. */
function median(values: readonly number[]): number | null {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  return sorted.length === 0 ? null : quantile(sorted, 0.5);
}

/** NaN when there are no values. */
function mean(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}
