import {
  anyHousingType,
  cleanLines,
  housingTypes,
  readAddress,
  readNumber,
  withLinks,
} from './reading';
import type { Ad, AdReader } from './types';

/** "Kerrostalo, 1966", or without the year. */
const BUILDING = new RegExp(`^(${anyHousingType})(?:, (\\d{4}))?$`, 'i');

/**
 * Reads sale ads from the text of an Etuovi results page that the user has copied. In each, the
 * address comes right before the type of building. Names of sellers and agents, which come
 * before the address or after the size, are left out.
 */
export const etuovi: AdReader = {
  id: 'etuovi',
  read(text, html) {
    const lines = cleanLines(text);
    const starts = lines.flatMap((line, index) =>
      BUILDING.test(line) && readAddress(lines[index - 1] ?? '') !== null ? [index] : [],
    );
    const ads = starts.flatMap((start, index) => {
      const ad = readAd(lines[start - 1] ?? '', lines.slice(start, starts[index + 1]));
      return ad ? [ad] : [];
    });
    return withLinks(ads, html);
  },
};

function readAd(before: string, [building = '', ...rest]: readonly string[]): Ad | null {
  const address = readAddress(before);
  const find = <T>(read: (line: string) => T | null) =>
    rest.map(read).find((found) => found !== null) ?? null;
  const priceEur = find((line) => readNumber(line, '€'));
  if (address === null || priceEur === null) return null;
  const [, type = '', year] = BUILDING.exec(building) ?? [];
  const layout = find((line) => /^\d+ ?h(?!\p{L}).*$/iu.exec(line)?.[0] ?? null) ?? '';
  return {
    kind: 'sale',
    address,
    priceEur,
    areaM2: find((line) => readNumber(line, 'm²')),
    rooms: Number.parseInt(layout, 10) || null,
    // "3 h" alone is only the number of rooms.
    layout: /^\d+ ?h$/i.test(layout) ? '' : layout,
    floor: find((line) => /^Kerros (\d+(?:\/\d+)?)$/.exec(line)?.[1] ?? null),
    housingType: housingTypes[type.toLowerCase()] ?? 'other',
    buildYear: Number(year ?? NaN) || null,
    available: null,
    url: null,
  };
}
