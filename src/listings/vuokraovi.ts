import {
  anyHousingType,
  cleanLines,
  housingTypes,
  readAddress,
  readNumber,
  withLinks,
} from './reading';
import type { Ad, AdReader } from './types';

/** "Kerrostalo | 2h + k + s", the one line that every ad has. */
const HEADING = new RegExp(`^(${anyHousingType}) \\| (.+)$`, 'i');

/**
 * Reads rental ads from the text of a Vuokraovi results page that the user has copied.
 * Landlords' names are in the text too, and are left out.
 */
export const vuokraovi: AdReader = {
  id: 'vuokraovi',
  read(text, html) {
    const lines = cleanLines(text);
    const starts = lines.flatMap((line, index) => (HEADING.test(line) ? [index] : []));
    const ads = starts.flatMap((start, index) => {
      const ad = readAd(lines.slice(start, starts[index + 1]));
      return ad ? [ad] : [];
    });
    return withLinks(ads, html);
  },
};

function readAd([heading = '', second = '', ...rest]: readonly string[]): Ad | null {
  const [, type = '', layout = ''] = HEADING.exec(heading) ?? [];
  const address = readAddress(second);
  const after = (label: string) => {
    const index = rest.indexOf(label);
    return index === -1 ? '' : (rest[index + 1] ?? '');
  };
  const priceEur = readNumber(after('Vuokra'), '€/kk');
  // Without a rent it is something else than a home for rent.
  if (address === null || priceEur === null) return null;
  return {
    kind: 'rent',
    address,
    priceEur,
    areaM2: readNumber(after('Koko'), 'm²'),
    rooms: Number(/^(\d+)\s*h/i.exec(layout)?.[1] ?? NaN) || null,
    layout,
    floor: null,
    housingType: housingTypes[type.toLowerCase()] ?? 'other',
    buildYear: readNumber(after('Vuosi'), ''),
    available: rest.map(readAvailable).find((found) => found !== null) ?? null,
    url: null,
  };
}

function readAvailable(line: string): string | null {
  if (line === 'Heti vapaa') return 'now';
  const [, day = '', month = '', year] = /^Vapautuu (\d\d?)\.(\d\d?)\.(\d{4})$/.exec(line) ?? [];
  return year === undefined ? null : `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}
