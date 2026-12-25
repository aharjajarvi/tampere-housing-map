import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { strings } from '../strings';
import type { Measure } from './measures';
import { colorOf } from '../quantiles';
import { colorScale } from './scale';
import type { DwellingType, PostalAreaCollection, PostalAreaProperties } from './types';

/** What the price layer currently shows. */
export interface PriceView {
  readonly measure: Measure;
  readonly type: DwellingType;
  readonly period: string;
  /** Size of the dwelling to calculate totals for, if given. */
  readonly sizeM2: number | null;
}

export interface PriceValue {
  readonly price: number | null;
  readonly count: number | null;
}

/** Postal areas as drawn. Those without a price have no `color`. */
export type ShadedAreas = FeatureCollection<
  Polygon | MultiPolygon,
  PostalAreaProperties & { readonly color?: string }
>;

export function priceIn(postalCode: string, { measure, type, period }: PriceView): PriceValue {
  const { areas, areaOf, periods } = measure.table;
  const areaId = areaOf ? areaOf[postalCode]?.id : postalCode;
  const series = areaId === undefined ? undefined : areas[areaId]?.[type];
  const index = periods.indexOf(period);
  return { price: series?.price[index] ?? null, count: series?.count[index] ?? null };
}

export function shadeAreas(areas: PostalAreaCollection, view: PriceView): ShadedAreas {
  const scale = colorScale(view.measure, view.type);
  return {
    type: 'FeatureCollection',
    features: areas.features.map((area) => {
      const { price } = priceIn(area.properties.postalCode, view);
      const color = price === null ? {} : { color: colorOf(price, scale) };
      return { ...area, properties: { ...area.properties, ...color } };
    }),
  };
}

/** The area, its price and what that is based on, and the total, on lines of their own. */
export function describeArea(area: PostalAreaProperties, view: PriceView): string {
  return [
    strings.postalArea(area.postalCode, area.name, area.municipality),
    describePrice(area.postalCode, view),
    describeTotal(area.postalCode, view),
  ]
    .filter((line) => line !== null)
    .join('\n');
}

export function describePrice(postalCode: string, view: PriceView): string {
  const { measure } = view;
  const { price, count } = priceIn(postalCode, view);
  const value =
    price !== null
      ? measure.formatPrice(price)
      : count !== null
        ? strings.priceWithheld
        : strings.noPrice;
  const basis = count === null ? '' : `, ${measure.formatCount(count)}`;
  const group = measure.table.areaOf?.[postalCode]?.name;
  return `${group === undefined ? '' : `${group}: `}${value}${basis}`;
}

/** Null without a price or a size. */
export function describeTotal(postalCode: string, view: PriceView): string | null {
  const { price } = priceIn(postalCode, view);
  const { measure, sizeM2 } = view;
  return price === null || sizeM2 === null ? null : measure.formatTotal(price, sizeM2);
}
