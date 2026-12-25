import type { Ad, AdReader, HousingType } from './types';

const housingTypes: Readonly<Record<string, HousingType>> = {
  kerrostalo: 'flat',
  luhtitalo: 'flat',
  rivitalo: 'terraced',
  paritalo: 'semi-detached',
  omakotitalo: 'detached',
  erillistalo: 'detached',
  'puutalo-osake': 'other',
};

/** "Kerrostalo | 2h + k + s", the one line that every ad has. */
const HEADING = new RegExp(`^(${Object.keys(housingTypes).join('|')}) \\| (.+)$`, 'i');

/**
 * Reads rental ads from the text of a results page that the user has copied. Landlords'
 * names are in the text too, and are left out.
 */
export const copiedPage: AdReader = {
  id: 'copied-page',
  read(text, html) {
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .filter((line) => line !== '');
    const starts = lines.flatMap((line, index) => (HEADING.test(line) ? [index] : []));
    const ads = starts.flatMap((start, index) => {
      const ad = readAd(lines.slice(start, starts[index + 1]));
      return ad ? [ad] : [];
    });
    return withLinks(ads, html);
  },
};

function readAd([heading = '', address = '', ...rest]: readonly string[]): Ad | null {
  const [, type = '', layout = ''] = HEADING.exec(heading) ?? [];
  const parts = address.split(',').map((part) => fixCase(part.trim()));
  if (parts.length < 2 || parts.includes('')) return null;
  const after = (label: string) => {
    const index = rest.indexOf(label);
    return index === -1 ? '' : (rest[index + 1] ?? '');
  };
  const priceEur = readNumber(after('Vuokra'), '€/kk');
  // Without a rent it is something else than a home for rent.
  if (priceEur === null) return null;
  return {
    kind: 'rent',
    address: parts.join(', '),
    priceEur,
    areaM2: readNumber(after('Koko'), 'm²'),
    rooms: Number(/^(\d+)\s*h/i.exec(layout)?.[1] ?? NaN) || null,
    layout,
    housingType: housingTypes[type.toLowerCase()] ?? 'other',
    buildYear: readNumber(after('Vuosi'), ''),
    available: rest.map(readAvailable).find((found) => found !== null) ?? null,
    url: null,
  };
}

/** Finnish numbers: "1 031,50 €/kk". */
function readNumber(text: string, unit: string): number | null {
  if (!text.endsWith(unit)) return null;
  const digits = text.slice(0, text.length - unit.length).replace(/\s/g, '');
  return /^\d+(,\d+)?$/.test(digits) ? Number(digits.replace(',', '.')) : null;
}

function readAvailable(line: string): string | null {
  if (line === 'Heti vapaa') return 'now';
  const [, day = '', month = '', year] = /^Vapautuu (\d\d?)\.(\d\d?)\.(\d{4})$/.exec(line) ?? [];
  return year === undefined ? null : `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
}

/** Some landlords write "TAMPERE". A letter for the staircase stays as it is. */
function fixCase(text: string): string {
  return text.length > 2 && !/\d/.test(text) && text === text.toLocaleUpperCase('fi')
    ? text
        .toLocaleLowerCase('fi')
        .replace(/(^|[\s-])(\p{L})/gu, (_, before: string, letter: string) => {
          return before + letter.toLocaleUpperCase('fi');
        })
    : text;
}

/**
 * Adds the address of each ad's own page, when the browser copied links along. Links are
 * told apart by the home's address in them, and several at one address by their order.
 */
function withLinks(ads: readonly Ad[], html: string): Ad[] {
  if (html === '') return [...ads];
  // Parsed only: nothing in it is run, loaded or shown.
  const page = new DOMParser().parseFromString(html, 'text/html');
  const links = new Map<string, string>();
  for (const anchor of page.querySelectorAll('a[href]')) {
    const url = anchor.getAttribute('href') ?? '';
    if (!/^https:\/\//.test(url)) continue;
    links.set(url, `${links.get(url) ?? ''} ${normalize(anchor.textContent)}`);
  }
  const unused = new Set(links.keys());
  return ads.map((ad) => {
    const street = normalize(ad.address.split(',')[0] ?? '');
    const isWhole = new RegExp(`(^|\\W)${escape(street)}($|\\W)`);
    const url = [...unused].find((candidate) => isWhole.test(links.get(candidate) ?? ''));
    if (url === undefined) return ad;
    unused.delete(url);
    return { ...ad, url };
  });
}

const normalize = (text: string) => text.replace(/\s+/g, ' ').trim().toLowerCase();
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
