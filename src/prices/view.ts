import type { FeatureCollection, MultiPolygon, Polygon } from 'geojson';
import { prices } from '../config';
import { strings } from '../strings';
import type { Measure } from './measures';
import type { DwellingType, PostalAreaCollection, PostalAreaProperties } from './types';

/** What the price layer currently shows. */
export interface PriceView {
  readonly measure: Measure;
  readonly type: DwellingType;
  readonly period: string;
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

/** A class includes its lower limit. */
export function priceColor(price: number, breaks: readonly number[]): string {
  const index = breaks.filter((limit) => price >= limit).length;
  return prices.colors[index] ?? prices.colors[0];
}

export function shadeAreas(areas: PostalAreaCollection, view: PriceView): ShadedAreas {
  return {
    type: 'FeatureCollection',
    features: areas.features.map((area) => {
      const { price } = priceIn(area.properties.postalCode, view);
      const color = price === null ? {} : { color: priceColor(price, view.measure.breaks) };
      return { ...area, properties: { ...area.properties, ...color } };
    }),
  };
}

/** Two lines: the area, then its price and what that is based on. */
export function describeArea(area: PostalAreaProperties, view: PriceView): string {
  const { measure } = view;
  const { price, count } = priceIn(area.postalCode, view);
  const value =
    price !== null
      ? measure.formatPrice(price)
      : count !== null
        ? strings.priceWithheld
        : strings.noPrice;
  const basis = count === null ? '' : `, ${measure.formatCount(count)}`;
  const group = measure.table.areaOf?.[area.postalCode]?.name;
  return [
    strings.postalArea(area.postalCode, area.name, area.municipality),
    `${group === undefined ? '' : `${group}: `}${value}${basis}`,
  ].join('\n');
}
