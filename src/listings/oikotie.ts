import {
  anyHousingType,
  cleanLines,
  housingTypes,
  readAddress,
  readNumber,
  withLinks,
} from './reading';
import type { Ad, AdReader } from './types';

/** Rent and sale price. */
const UNITS = { rent: '€ / kk', sale: '€' } as const;
/** "Kerrostalo, 1963", or without the year. */
const BUILDING = new RegExp(`^(${anyHousingType})(?:, (\\d{4}))?$`, 'i');

/**
 * Reads rental and sale ads from the text of an Oikotie results page that the user has copied. In each,
 * the address comes right before the price. Names of landlords and agents, which come before or
 * after, are left out.
 */
export const oikotie: AdReader = {
  id: 'oikotie',
  read(text, html) {
    const lines = cleanLines(text);
    const prices = lines.flatMap((line, index) => (readPrice(line) ? [index] : []));
    const ads = prices.flatMap((price, index) => {
      const ad = readAd(lines[price - 1] ?? '', lines.slice(price, prices[index + 1]));
      return ad ? [ad] : [];
    });
    return withLinks(ads, html);
  },
};

function readPrice(line: string): Pick<Ad, 'kind' | 'priceEur'> | null {
  for (const kind of ['rent', 'sale'] as const) {
    const priceEur = readNumber(line, UNITS[kind]);
    if (priceEur !== null) return { kind, priceEur };
  }
  return null;
}

function readAd(before: string, [first = '', ...rest]: readonly string[]): Ad | null {
  const address = readAddress(before);
  const price = readPrice(first);
  if (address === null || !price) return null;
  const find = <T>(read: (line: string) => T | null) =>
    rest.map(read).find((found) => found !== null) ?? null;
  const building = find((line) => BUILDING.exec(line));
  const floor = rest.indexOf('Kerros');
  return {
    ...price,
    address,
    areaM2: find((line) => readNumber(line, 'm²')),
    rooms: find((line) => Number(/^Huoneita (\d+)$/.exec(line)?.[1] ?? NaN) || null),
    // The page does not tell.
    layout: '',
    floor: floor === -1 ? null : (/^\d+(\/\d+)?$/.exec(rest[floor + 1] ?? '')?.[0] ?? null),
    housingType: housingTypes[building?.[1]?.toLowerCase() ?? ''] ?? 'other',
    buildYear: Number(building?.[2] ?? NaN) || null,
    available: null,
    url: null,
  };
}
