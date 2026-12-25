/** Shapes of the files in data/processed/prices/, shared with the pipeline. */
import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';

export interface PostalAreaProperties {
  readonly postalCode: string;
  readonly name: string;
  readonly municipality: string;
}

export type PostalAreaCollection = FeatureCollection<Polygon | MultiPolygon, PostalAreaProperties>;

/** `flat3` means three rooms or more. Kitchens are not counted as rooms. */
export const dwellingTypes = ['flat1', 'flat2', 'flat3', 'terraced'] as const;
export type DwellingType = (typeof dwellingTypes)[number];

/** One entry per period of the table. */
export interface PriceSeries {
  /** Euros per square metre. Null when suppressed or missing. */
  readonly price: readonly (number | null)[];
  /** Sales or tenancies behind the price. Known for some suppressed prices too. */
  readonly count: readonly (number | null)[];
}

/** The building types that prices for whole municipalities are split by. */
export type BuildingType = 'flats' | 'terraced';

export interface PriceTable<Type extends string = DwellingType> {
  /** When Statistics Finland last updated the table. */
  readonly updated: string;
  /** Years ("2025") or quarters ("2026Q3"), oldest first. */
  readonly periods: readonly string[];
  /** By area id, which is the postal code unless `areaOf` says otherwise. */
  readonly areas: Readonly<Record<string, Partial<Record<Type, PriceSeries>>>>;
  /** For tables with areas of several postal codes: the area of each code. */
  readonly areaOf?: Readonly<Record<string, { readonly id: string; readonly name: string }>>;
}

export interface RentTables {
  /** Recent quarters, for the three parts of Tampere. */
  readonly current: PriceTable;
  /** Finer, but ended: one area per postal code. */
  readonly archived: PriceTable;
}

/** Sale prices by municipality, with the municipality's name as the area id. */
export type MunicipalPrices = PriceTable<BuildingType>;
