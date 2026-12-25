import type { FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';
import type {
  DwellingType,
  PostalAreaCollection,
  PriceSeries,
  PriceTable,
} from '../../src/prices/types';

/** The fields used from Statistics Finland's postal code layer. */
export interface PostalAreaSource {
  readonly posti_alue: string;
  readonly nimi: string;
  readonly kunta: string;
}

export type PostalAreaSourceCollection = FeatureCollection<
  Polygon | MultiPolygon,
  PostalAreaSource
> & { readonly numberMatched: number };

export function buildPostalAreas(
  source: PostalAreaSourceCollection,
  municipalities: readonly { readonly code: string; readonly name: string }[],
): PostalAreaCollection {
  if (source.features.length === 0 || source.features.length !== source.numberMatched) {
    throw new Error(`Got ${source.features.length} of ${source.numberMatched} postal areas`);
  }
  const names = new Map(municipalities.map(({ code, name }) => [code, name]));
  return {
    type: 'FeatureCollection',
    features: source.features.map(({ geometry, properties }) => ({
      type: 'Feature',
      properties: {
        postalCode: properties.posti_alue,
        name: properties.nimi,
        municipality: names.get(properties.kunta) ?? '',
      },
      geometry:
        geometry.type === 'Polygon'
          ? { type: 'Polygon', coordinates: geometry.coordinates.map(roundRing) }
          : {
              type: 'MultiPolygon',
              coordinates: geometry.coordinates.map((polygon) => polygon.map(roundRing)),
            },
    })),
  };
}

/** Five decimals is about 1 m; the source is already generalised. */
function roundRing(ring: Position[]): Position[] {
  return ring.map((position) => position.map((value) => Math.round(value * 1e5) / 1e5));
}

/** The parts used of a JSON-stat 2 dataset. */
export interface JsonStat {
  readonly updated: string;
  readonly id: readonly string[];
  readonly size: readonly number[];
  readonly dimension: Readonly<
    Record<string, { readonly category: { readonly index: Readonly<Record<string, number>> } }>
  >;
  /** All cells in one list; the last dimension changes fastest. */
  readonly value: readonly (number | null)[];
}

/** Which codes of a table hold what. */
export interface TableCodes<Type extends string = DwellingType> {
  readonly period: string;
  readonly area: string;
  readonly type: string;
  readonly types: Partial<Record<Type, string>>;
  readonly contents: string;
  readonly price: string;
  readonly count: string;
  /** The one code used of any further dimension. */
  readonly fixed?: Readonly<Record<string, string>>;
}

/** Suppressed and missing prices are null in the source and stay null. */
export function buildPriceTable<Type extends string = DwellingType>(
  source: JsonStat,
  codes: TableCodes<Type>,
): PriceTable<Type> {
  const cells = source.size.reduce((product, size) => product * size, 1);
  if (source.value.length !== cells) {
    throw new Error(`Got ${source.value.length} of ${cells} table cells`);
  }
  const periods = categories(source, codes.period);
  const areas: Record<string, Partial<Record<Type, PriceSeries>>> = {};
  for (const area of categories(source, codes.area)) {
    const series: Partial<Record<Type, PriceSeries>> = {};
    for (const [type, typeCode] of Object.entries(codes.types) as [Type, string][]) {
      const read = (content: string) =>
        periods.map((period) =>
          cell(source, {
            ...codes.fixed,
            [codes.period]: period,
            [codes.area]: area,
            [codes.type]: typeCode,
            [codes.contents]: content,
          }),
        );
      series[type] = { price: read(codes.price), count: read(codes.count) };
    }
    areas[area] = series;
  }
  return { updated: source.updated, periods, areas };
}

function categories(source: JsonStat, dimension: string): string[] {
  const index = source.dimension[dimension]?.category.index;
  if (!index) throw new Error(`The table has no dimension "${dimension}"`);
  return Object.keys(index).sort((a, b) => (index[a] ?? 0) - (index[b] ?? 0));
}

function cell(source: JsonStat, codes: Readonly<Record<string, string>>): number | null {
  let position = 0;
  source.id.forEach((dimension, i) => {
    const code = codes[dimension];
    const index =
      code === undefined ? undefined : source.dimension[dimension]?.category.index[code];
    if (index === undefined) throw new Error(`The table has no "${code}" in "${dimension}"`);
    position = position * (source.size[i] ?? 0) + index;
  });
  return source.value[position] ?? null;
}

/** The parts used of an item in Statistics Finland's classification service. */
export interface ClassificationItem {
  readonly code: string;
  readonly classificationItemNames: readonly { readonly name: string }[];
  readonly explanatoryNotes: readonly { readonly includes?: readonly (string | null)[] }[];
}

/** The area that each postal code belongs to, for areas defined by postal codes. */
export function buildAreaOf(
  items: readonly ClassificationItem[],
  areaIds: readonly string[],
): NonNullable<PriceTable['areaOf']> {
  const areaOf: Record<string, { id: string; name: string }> = {};
  for (const id of areaIds) {
    const item = items.find(({ code }) => code === id);
    const notes = item?.explanatoryNotes.flatMap(({ includes }) => includes ?? []) ?? [];
    const postalCodes = notes.join(' ').match(/\b\d{5}\b/g);
    if (!item || !postalCodes) throw new Error(`No postal codes are listed for area ${id}`);
    for (const postalCode of postalCodes) {
      if (areaOf[postalCode]) throw new Error(`${postalCode} is in two areas`);
      areaOf[postalCode] = { id, name: item.classificationItemNames[0]?.name ?? id };
    }
  }
  return areaOf;
}
