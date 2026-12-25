import { gridDiskDistances } from 'h3-js';
import type { DwellingType } from '../prices/types';
import { strings } from '../strings';
import type { PriceKind } from './settings';
import type { Criterion, Place } from './view';

/** What a home costs. */
export interface HomePrice {
  readonly kind: PriceKind;
  /** Euros per square metre, a month for rents; null when not known. */
  readonly perM2: number | null;
  readonly rooms: number | null;
}

/** Prices are published for flats of one, two, and three or more rooms. */
export function typeForRooms(rooms: number | null): DwellingType | null {
  if (rooms === null || rooms < 1) return null;
  return rooms === 1 ? 'flat1' : rooms === 2 ? 'flat2' : 'flat3';
}

/** Homes next to a road or a new area can stand just outside the residential hexagons. */
const MAX_RINGS = 2;

/** The residential hexagon a home is in, or else one next to it. */
export function nearestPlace(cell: string, places: ReadonlyMap<string, Place>): Place | undefined {
  // From the nearest outwards.
  for (const near of gridDiskDistances(cell, MAX_RINGS).flat()) {
    const place = places.get(near);
    if (place) return place;
  }
  return undefined;
}

/**
 * The same criteria for a home on offer: its own price takes the place of the area's, and how
 * many homes are sold or rented nearby no longer matters.
 */
export function homeCriteria(criteria: readonly Criterion[], home: HomePrice): Criterion[] {
  return criteria.flatMap((criterion) => {
    switch (criterion.id) {
      case 'availability':
        return [];
      case 'price':
        return [homePrice(criterion, home)];
      default:
        return [criterion];
    }
  });
}

function homePrice(area: Criterion, { kind, perM2 }: HomePrice): Criterion {
  const text = (value: number) =>
    kind === 'sale' ? strings.salePriceValue(value) : strings.briefRent(value);
  const average = (place: Place) => {
    const value = area.valueAt(place);
    return value === null
      ? strings.noAreaAverage
      : strings.areaAverage(area.summarize(value, place));
  };
  return {
    ...area,
    label: strings.homePrice[kind],
    valueAt: () => perM2,
    describe: (value, place) =>
      value === null ? strings.unknown : strings.homePriceDetail(text(value), average(place)),
    summarize: (value) => (value === null ? strings.unknown : text(value)),
    footnote: average,
  };
}
