import type { Ad, HousingType } from './types';

/** What the readers of copied pages share. */

export const housingTypes: Readonly<Record<string, HousingType>> = {
  kerrostalo: 'flat',
  luhtitalo: 'flat',
  rivitalo: 'terraced',
  paritalo: 'semi-detached',
  omakotitalo: 'detached',
  erillistalo: 'detached',
  'puutalo-osake': 'other',
};

/** Matches any of the types, for use in a regular expression. */
export const anyHousingType = Object.keys(housingTypes).join('|');

/** Lines that say something, with single spaces only. */
export function cleanLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line !== '');
}

/** Finnish numbers: "1 031,50 €/kk". */
export function readNumber(text: string, unit: string): number | null {
  if (!text.endsWith(unit)) return null;
  const digits = text.slice(0, text.length - unit.length).replace(/\s/g, '');
  return /^\d+(,\d+)?$/.test(digits) ? Number(digits.replace(',', '.')) : null;
}

/** "Street 1, District, Municipality" in even capitals; null for anything else. */
export function readAddress(line: string): string | null {
  const parts = line.split(',').map((part) => fixCase(part.trim()));
  // "67,5 m²" has a comma too.
  if (!/^\p{L}/u.test(line)) return null;
  return parts.length < 2 || parts.includes('') ? null : parts.join(', ');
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
export function withLinks(ads: readonly Ad[], html: string): Ad[] {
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
