import { formatCsv, parseCsv } from '../csv';
import { addressKey, isSameHome } from './store';
import { accuracies, housingTypes, MAX_NOTE_LENGTH, ratings, type Ad, type Listing } from './types';

/** How spreadsheets write numbers here. With decimal commas, semicolons part the columns. */
export interface CsvStyle {
  readonly decimal: ',' | '.';
}

/** The browser's language stands for that of the spreadsheet. */
export function localCsvStyle(locale?: string): CsvStyle {
  return { decimal: (1.5).toLocaleString(locale).includes(',') ? ',' : '.' };
}

const columns = [
  'address',
  'kind',
  'price',
  'area_m2',
  'rooms',
  'layout',
  'floor',
  'floors',
  'type',
  'built',
  'free',
  'rating',
  'note',
  'url',
  'latitude',
  'longitude',
  'position',
  'first_seen',
  'last_seen',
  'source',
  'id',
] as const;
type Column = (typeof columns)[number];

export function toCsv(listings: readonly Listing[], { decimal }: CsvStyle): string {
  const number = (value: number | null | undefined) =>
    value === null || value === undefined ? '' : String(value).replace('.', decimal);
  const rows = listings.map((home): Readonly<Record<Column, string>> => {
    // Apart, as a spreadsheet takes "2/5" for a date.
    const [floor = '', floors = ''] = (home.floor ?? '').split('/');
    return {
      address: guard(home.address),
      kind: home.kind,
      price: number(home.priceEur),
      area_m2: number(home.areaM2),
      rooms: number(home.rooms),
      layout: guard(home.layout),
      floor: guard(floor),
      floors: guard(floors),
      type: guard(home.housingType),
      built: number(home.buildYear),
      free: guard(home.available ?? ''),
      rating: home.rating ?? '',
      note: guard(home.note),
      url: home.url ?? '',
      latitude: number(home.position?.[1]),
      longitude: number(home.position?.[0]),
      position: home.accuracy ?? '',
      first_seen: home.firstSeen,
      last_seen: home.lastSeen,
      source: guard(home.source),
      id: home.id,
    };
  });
  const records = [columns, ...rows.map((row) => columns.map((column) => row[column]))];
  // Without the mark at the start, Excel misreads letters such as "ä".
  return `\uFEFF${formatCsv(records, decimal === ',' ? ';' : ',')}`;
}

/**
 * A spreadsheet would run text that starts like a formula, and part of it comes from ads.
 * An apostrophe in front makes it text; `unguard` takes it away.
 */
function guard(text: string): string {
  return /^'*[=+\-@\t]/.test(text) ? `'${text}` : text;
}

function unguard(text: string): string {
  return /^'+[=+\-@\t]/.test(text) ? text.slice(1) : text;
}

/** One home in a file, with only what the file has a column for. */
export interface CsvHome {
  readonly id: string | null;
  readonly details: Partial<Omit<Listing, 'id'>> & Pick<Listing, 'address'>;
}

export interface CsvContent {
  readonly homes: readonly CsvHome[];
  /** Rows without an address. */
  readonly skipped: number;
  /** Values that make no sense in their column, and were left out. */
  readonly unread: number;
}

/** Null when it is no table of homes: at least a column named "address" is needed. */
export function readCsv(text: string): CsvContent | null {
  const delimiter = findDelimiter(text);
  let records: string[][];
  try {
    records = [...parseCsv(text, delimiter)];
  } catch (error) {
    console.warn(error);
    return null;
  }
  const header = records.shift()?.map((name) => name.trim().toLowerCase()) ?? [];
  if (!header.includes('address')) return null;

  let skipped = 0;
  let unread = 0;
  const homes = records.flatMap((record): CsvHome[] => {
    if (record.every((value) => value.trim() === '')) return [];
    const has = (column: Column) => header.includes(column);
    const text = (column: Column) => unguard((record[header.indexOf(column)] ?? '').trim());
    /** Null for an empty value, and for one that `read` can do nothing with. */
    const value = <T>(column: Column, read: (text: string) => T | null): T | null => {
      const given = text(column);
      if (given === '') return null;
      const found = read(given);
      if (found === null) unread++;
      return found;
    };
    const oneOf =
      <T extends string>(known: readonly T[]) =>
      (given: string) =>
        known.find((option) => option === given.toLowerCase()) ?? null;
    const number = (column: Column, min = 0, max = Infinity) =>
      value(column, (given) => {
        const found = readNumber(given, delimiter);
        return found !== null && found >= min && found <= max ? found : null;
      });

    const address = text('address').replace(/\s+/g, ' ');
    if (address === '') {
      skipped++;
      return [];
    }
    const kind = value('kind', oneOf(['sale', 'rent'] as const));
    const firstSeen = value('first_seen', readDate);
    const lastSeen = value('last_seen', readDate);
    const source = text('source');
    const [latitude, longitude] = [number('latitude', -90, 90), number('longitude', -180, 180)];
    const floor = text('floor');
    const floors = text('floors');
    const id = text('id');
    return [
      {
        // It is used in lists parted by spaces.
        id: /^[\w-]{1,64}$/.test(id) ? id : null,
        details: {
          address,
          ...(kind ? { kind } : {}),
          ...(has('price') ? { priceEur: number('price') } : {}),
          ...(has('area_m2') ? { areaM2: number('area_m2') } : {}),
          ...(has('rooms') ? { rooms: number('rooms') } : {}),
          ...(has('layout') ? { layout: text('layout') } : {}),
          ...(has('floor')
            ? { floor: floor === '' ? null : floors === '' ? floor : `${floor}/${floors}` }
            : {}),
          ...(has('type') ? { housingType: value('type', oneOf(housingTypes)) ?? 'other' } : {}),
          ...(has('built') ? { buildYear: number('built') } : {}),
          ...(has('free')
            ? {
                available: value('free', (given) =>
                  given.toLowerCase() === 'now' ? 'now' : readDate(given),
                ),
              }
            : {}),
          ...(has('rating') ? { rating: value('rating', oneOf(ratings)) } : {}),
          ...(has('note') ? { note: readNote(record[header.indexOf('note')] ?? '') } : {}),
          // It becomes a link, so nothing but a web address will do.
          ...(has('url')
            ? { url: value('url', (given) => (isWebAddress(given) ? given : null)) }
            : {}),
          ...(latitude !== null && longitude !== null
            ? {
                position: [longitude, latitude] as const,
                accuracy: value('position', oneOf(accuracies)) ?? 'user',
              }
            : {}),
          ...(firstSeen ? { firstSeen } : {}),
          ...(lastSeen ? { lastSeen } : {}),
          ...(source === '' ? {} : { source }),
        },
      },
    ];
  });
  return { homes, skipped, unread };
}

/** What parts the names in the first line. */
function findDelimiter(text: string): string {
  const [line = ''] = text.split(/[\r\n]/, 1);
  const count = (delimiter: string) => line.split(delimiter).length;
  return [';', '\t', ','].reduce((best, next) => (count(next) > count(best) ? next : best));
}

/** Reads "1 234,5", "1234.5" and, where commas part the columns, "1,234". */
function readNumber(text: string, delimiter: string): number | null {
  const plain = text.replace(/\s/g, '');
  const isGrouped = delimiter === ',' && /^\d{1,3}(,\d{3})+(\.\d+)?$/.test(plain);
  const normal = isGrouped ? plain.replaceAll(',', '') : plain.replace(',', '.');
  return /^-?\d+(\.\d+)?$/.test(normal) ? Number(normal) : null;
}

/** Reads 2027-02-01, and 1.2.2027 as a Finnish spreadsheet writes it. */
export function readDate(text: string): string | null {
  const [, day = '', month = '', year = ''] = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(text) ?? [];
  const date = year === '' ? text : `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return null;
  const time = new Date(`${date}T00:00:00Z`);
  // 31 February becomes a day in March.
  return !Number.isNaN(time.getTime()) && time.toISOString().startsWith(date) ? date : null;
}

/** With spaces at its ends, so that a note comes back as it was. */
const readNote = (text: string) => unguard(text).replace(/\r\n?/g, '\n').slice(0, MAX_NOTE_LENGTH);

export function isWebAddress(text: string): boolean {
  return /^https:\/\//.test(text) && URL.canParse(text);
}

export interface CsvMerged {
  readonly listings: readonly Listing[];
  readonly added: number;
  /** Homes that were there already, and changed. */
  readonly updated: number;
  /** Homes that were there already, just as in the file. */
  readonly same: number;
  /** Homes whose rating or note was replaced, or would have been. */
  readonly verdicts: number;
}

/**
 * Adds a file's homes to the saved ones. A home is known by its id, or else as copied ads are.
 * What the file says of it wins, also where a home of the same id has an empty value: it was
 * cleared in the spreadsheet.
 */
export function mergeCsv(
  saved: readonly Listing[],
  homes: readonly CsvHome[],
  {
    today,
    kind,
    keepVerdicts = false,
  }: {
    readonly today: string;
    /** Of homes that do not tell theirs. */
    readonly kind: Listing['kind'];
    /** Leaves ratings and notes that are there already as they are. */
    readonly keepVerdicts?: boolean;
  },
): CsvMerged {
  const listings = [...saved];
  /** Homes that a row with an id was about. */
  const known = new Set<string>();
  let added = 0;
  let updated = 0;
  let same = 0;
  let verdicts = 0;
  for (const { id, details } of homes) {
    const ad: Ad = { ...emptyAd(kind), ...details };
    let index = id === null ? -1 : listings.findIndex((home) => home.id === id);
    const isById = index >= 0;
    // Two rows with ids of their own are two homes, however alike.
    if (!isById) index = listings.findIndex((home) => !known.has(home.id) && isSameHome(home, ad));
    const old = listings[index];
    if (!old) {
      const seen = { firstSeen: today, lastSeen: today };
      const unknown = { source: 'csv', position: null, accuracy: null, rating: null, note: '' };
      listings.push({ ...unknown, ...seen, ...ad, ...details, id: id ?? crypto.randomUUID() });
      if (id !== null) known.add(id);
      added++;
      continue;
    }
    if (id !== null) known.add(old.id);
    const given = isById ? details : withoutEmpty(details);
    const next: Listing = { ...old, ...given };
    const isMoved = addressKey(old.address) !== addressKey(next.address);
    // The position in the file may still be that of the old address.
    const isStale = isMoved && next.position?.join() === old.position?.join();
    const replaced = isStale ? { ...next, position: null, accuracy: null } : next;
    const hadVerdict = old.rating !== null || old.note !== '';
    const isOther = replaced.rating !== old.rating || replaced.note !== old.note;
    if (hadVerdict && isOther) verdicts++;
    const own = keepVerdicts && hadVerdict ? { rating: old.rating, note: old.note } : {};
    const merged = { ...replaced, ...own };
    if (JSON.stringify(merged) === JSON.stringify(old)) same++;
    else updated++;
    listings[index] = merged;
  }
  return { listings, added, updated, same, verdicts };
}

export const emptyAd = (kind: Listing['kind']): Omit<Ad, 'address'> => ({
  kind,
  priceEur: null,
  areaM2: null,
  rooms: null,
  layout: '',
  floor: null,
  housingType: 'other',
  buildYear: null,
  available: null,
  url: null,
});

function withoutEmpty(details: CsvHome['details']): Partial<Listing> {
  return Object.fromEntries(
    Object.entries(details).filter(
      ([key, value]) =>
        value !== null && value !== '' && !(key === 'housingType' && value === 'other'),
    ),
  );
}

/** Excel saves "CSV" in the old encoding of Windows, and "CSV UTF-8" in the usual one. */
export function decodeText(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}
