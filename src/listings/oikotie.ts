import {
  anyHousingType,
  cleanLines,
  housingTypes,
  readAddress,
  readNumber,
  withLinks,
} from './reading';
import type { Ad, AdReader } from './types';

const RENT = '€ / kk';
/** "Kerrostalo, 1963", or without the year. */
const BUILDING = new RegExp(`^(${anyHousingType})(?:, (\\d{4}))?$`, 'i');

/**
 * Reads rental ads from the text of an Oikotie results page that the user has copied. In each,
 * the address comes right before the rent. Names of landlords and agents, which come before or
 * after, are left out.
 */
export const oikotie: AdReader = {
  id: 'oikotie',
  read(text, html) {
    const lines = cleanLines(text);
    const rents = lines.flatMap((line, index) => (readNumber(line, RENT) === null ? [] : [index]));
    const ads = rents.flatMap((rent, index) => {
      const ad = readAd(lines[rent - 1] ?? '', lines.slice(rent, rents[index + 1]));
      return ad ? [ad] : [];
    });
    return withLinks(ads, html);
  },
};

function readAd(before: string, [rent = '', ...rest]: readonly string[]): Ad | null {
  const address = readAddress(before);
  if (address === null) return null;
  const find = <T>(read: (line: string) => T | null) =>
    rest.map(read).find((found) => found !== null) ?? null;
  const building = find((line) => BUILDING.exec(line));
  const floor = rest.indexOf('Kerros');
  return {
    kind: 'rent',
    address,
    priceEur: readNumber(rent, RENT),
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
