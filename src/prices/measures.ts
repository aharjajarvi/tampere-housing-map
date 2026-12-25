import { prices } from '../config';
import { strings } from '../strings';
import type { DwellingType, PriceTable, RentTables } from './types';

/** Something the price layer can show: a table with its colour scale and wording. */
export interface Measure {
  readonly id: string;
  readonly label: string;
  readonly table: PriceTable;
  /** Dwelling types the table has, in display order. */
  readonly types: readonly DwellingType[];
  /** Limits between colours are multiples of this. */
  readonly breakStep: number;
  /** With the unit. */
  readonly formatPrice: (price: number) => string;
  /** The price of a dwelling, from the price per square metre and its size. */
  readonly formatTotal: (price: number, sizeM2: number) => string;
  /** How many sales or tenancies a price is based on. */
  readonly formatCount: (count: number) => string;
  readonly note?: string;
}

export function saleMeasure(table: PriceTable): Measure {
  return {
    id: 'sale',
    label: strings.salePrice,
    table,
    types: ['flat1', 'flat2', 'flat3', 'terraced'],
    breakStep: prices.saleBreakStep,
    formatPrice: strings.salePriceValue,
    formatTotal: strings.saleTotal,
    formatCount: strings.saleCount,
  };
}

export function rentMeasures({ current, archived }: RentTables): Measure[] {
  const common = {
    types: ['flat1', 'flat2', 'flat3'],
    breakStep: prices.rentBreakStep,
    formatPrice: strings.rentValue,
    formatTotal: strings.rentTotal,
    formatCount: strings.tenancyCount,
  } as const;
  return [
    {
      ...common,
      id: 'rent',
      label: strings.currentRent,
      table: current,
      note: strings.currentRentNote,
    },
    {
      ...common,
      id: 'archived-rent',
      label: strings.archivedRent(strings.period(archived.periods.at(-1) ?? '')),
      table: archived,
      note: strings.archivedRentNote(strings.period(archived.periods.at(-1) ?? '')),
    },
  ];
}
