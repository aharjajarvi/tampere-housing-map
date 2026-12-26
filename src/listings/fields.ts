import { studyArea } from '../config';
import { element, select } from '../dom';
import { locale } from '../language';
import { strings } from '../strings';
import { readAmount } from './amount';
import { isWebAddress, localCsvStyle, readDate } from './csvFile';
import { addressKey } from './store';
import { housingTypes, MAX_NOTE_LENGTH, ratings, type Listing } from './types';

/** What an ad tells of a home, in the order of the details. */
export const factFields = [
  'address',
  'kind',
  'price',
  'area',
  'rooms',
  'layout',
  'floor',
  'type',
  'year',
  'free',
  'url',
] as const;
export type FieldId = (typeof factFields)[number] | 'rating' | 'note';

export type Change = Partial<Omit<Listing, 'id'>>;
/** What the typed text changes, or why it cannot be used. */
export type Reading = { readonly change: Change } | { readonly problem: string };

/** Most homes looked at are here. */
const USUAL_MUNICIPALITY = 'Tampere';

export function fieldName(id: FieldId, kind: Listing['kind']): string {
  if (id === 'rating' || id === 'note') return strings.columns[id];
  return strings.homeFields[id === 'price' && kind === 'rent' ? 'rent' : id];
}

/** The value as it stands in its field. */
export function textOf(id: FieldId, listing: Listing): string {
  const number = (value: number | null) =>
    value?.toString().replace('.', localCsvStyle(locale).decimal) ?? '';
  switch (id) {
    case 'address':
    case 'kind':
    case 'layout':
    case 'note':
      return listing[id];
    case 'floor':
    case 'url':
    case 'rating':
      return listing[id] ?? '';
    case 'price':
      return number(listing.priceEur);
    case 'area':
      return number(listing.areaM2);
    case 'rooms':
      return number(listing.rooms);
    case 'year':
      return listing.buildYear?.toString() ?? '';
    case 'type':
      return listing.housingType;
    case 'free':
      return listing.available === 'now' ? strings.now : dayText(listing.available ?? '');
  }
}

/** 2027-02-01 as 1.2.2027, as dates are written here. */
function dayText(date: string): string {
  const [, year, month, day] = /^(\d{4})-(\d\d)-(\d\d)$/.exec(date) ?? [];
  return year === undefined ? date : `${Number(day)}.${Number(month)}.${year}`;
}

/**
 * Reads what was typed. Text that was left alone changes nothing, even if it would not be taken
 * when typed: ads can hold values that the fields do not accept.
 */
export function readField(id: FieldId, text: string, listing: Listing): Reading {
  if (text === textOf(id, listing)) return { change: {} };
  const given = text.replace(/\s+/g, ' ').trim();
  const { problems } = strings;
  /** Empty clears the value. */
  const value = <T>(
    parse: (text: string) => T | null,
    problem: string,
    use: (value: T | null) => Change,
  ): Reading => {
    const found = given === '' ? null : parse(given);
    return given !== '' && found === null ? { problem } : { change: use(found) };
  };
  const positive = (typed: string) => readAmount(typed) || null;
  switch (id) {
    case 'address': {
      const address = readAddress(given, listing.address);
      return address === null ? { problem: problems.needed } : { change: { address } };
    }
    case 'price':
      return value(positive, problems.number, (priceEur) => ({ priceEur }));
    case 'area':
      return value(positive, problems.number, (areaM2) => ({ areaM2 }));
    case 'rooms':
      return value(positive, problems.number, (rooms) => ({ rooms }));
    case 'floor':
      return value(
        (typed) => (/^-?\d+( ?\/ ?\d+)?$/.test(typed) ? typed.replace(/ /g, '') : null),
        problems.floor,
        (floor) => ({ floor }),
      );
    case 'year':
      return value(
        (typed) => (/^(1[5-9]|20)\d\d$/.test(typed) ? Number(typed) : null),
        problems.year,
        (buildYear) => ({ buildYear }),
      );
    case 'free':
      return value(
        (typed) => (['now', strings.now].includes(typed.toLowerCase()) ? 'now' : readDate(typed)),
        problems.free,
        (available) => ({ available }),
      );
    case 'url':
      return value(
        (typed) => (isWebAddress(typed) ? typed : null),
        problems.url,
        (url) => ({ url }),
      );
    case 'layout':
      return { change: { layout: given } };
    case 'note':
      return { change: { note: text.slice(0, MAX_NOTE_LENGTH) } };
    case 'kind':
      return { change: { kind: given === 'sale' ? 'sale' : 'rent' } };
    case 'type':
      return {
        change: { housingType: housingTypes.find((known) => known === given) ?? 'other' },
      };
    case 'rating':
      return { change: { rating: ratings.find((known) => known === given) ?? null } };
  }
}

/** "Street 5, District, Municipality", where the last can be left out. Null when empty. */
function readAddress(given: string, before: string): string | null {
  const parts = given
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '');
  const [street] = parts;
  if (street === undefined) return null;
  const last = (parts.length > 1 ? (parts.at(-1) ?? '') : '').toLowerCase();
  const known = studyArea.municipalities.find(({ name }) => name.toLowerCase() === last)?.name;
  if (known !== undefined) return [...parts.slice(0, -1), known].join(', ');
  // The ad can be of a home elsewhere.
  const isAsBefore = last !== '' && last === before.split(',').at(-1)?.trim().toLowerCase();
  return [...parts, ...(isAsBefore ? [] : [USUAL_MUNICIPALITY])].join(', ');
}

/** The home after the change. A home at another address has to be looked up. */
export function applyChange(listing: Listing, change: Change): Listing {
  const isMoved =
    change.address !== undefined && addressKey(listing.address) !== addressKey(change.address);
  return { ...listing, ...(isMoved ? { position: null, accuracy: null } : {}), ...change };
}

export interface FieldControl {
  readonly input: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
  /** Leaves alone what is being typed, and what could not be read. */
  show(listing: Listing): void;
}

interface FieldHandlers {
  onChange(change: Change): void;
  /** Why the text cannot be used; null when it is in order again. */
  onProblem(problem: string | null): void;
  /** Enter was pressed, with Shift or without. What was typed is saved already. */
  onEnter?(isUp: boolean): void;
}

/** A field for one fact of one home, saved when it is left or on Enter. */
export function createField(
  id: FieldId,
  listing: Listing,
  { onChange, onProblem, onEnter }: FieldHandlers,
): FieldControl {
  let current = listing;
  let shown = textOf(id, listing);
  let problem: string | null = null;
  const input = createInput(id);
  input.value = shown;
  input.dataset.field = id;
  name();

  function name(): void {
    input.setAttribute('aria-label', strings.cellOf(fieldName(id, current.kind), current.address));
  }
  function mark(next: string | null): void {
    problem = next;
    if (next === null) input.removeAttribute('aria-invalid');
    else input.setAttribute('aria-invalid', 'true');
    onProblem(next);
  }
  function commit(): void {
    // Also what was wrong and has been put back by hand.
    const reading = readField(id, input.value, current);
    if ('problem' in reading) {
      mark(reading.problem);
      return;
    }
    if (problem !== null) mark(null);
    const { change } = reading;
    const isSame = Object.entries(change).every(
      ([key, value]) => current[key as keyof Listing] === value,
    );
    current = applyChange(current, change);
    shown = textOf(id, current);
    input.value = shown;
    if (!isSame) onChange(change);
  }

  if (input instanceof HTMLSelectElement) input.addEventListener('change', commit);
  else
    input.addEventListener('blur', () => {
      if (input.value !== shown || problem !== null) commit();
    });
  input.addEventListener('focus', () => {
    if (problem !== null) onProblem(problem);
  });
  input.addEventListener('keydown', (event) => {
    const { key, shiftKey, isComposing } = event as KeyboardEvent;
    if (isComposing) return;
    if (key === 'Enter') {
      event.preventDefault();
      if (!(input instanceof HTMLSelectElement)) commit();
      if (problem === null) onEnter?.(shiftKey);
    }
    if (key === 'Escape' && (input.value !== shown || problem !== null)) {
      // Once more closes what the field is in.
      event.preventDefault();
      event.stopPropagation();
      input.value = shown;
      mark(null);
    }
  });

  return {
    input,
    show(next) {
      const isTyping = input.value !== shown || problem !== null;
      current = next;
      shown = textOf(id, next);
      if (!isTyping) input.value = shown;
      name();
    },
  };
}

function createInput(id: FieldId): FieldControl['input'] {
  switch (id) {
    case 'kind':
      return select('', [
        ['rent', strings.forRent],
        ['sale', strings.forSale],
      ]);
    case 'type':
      return select(
        '',
        housingTypes.map((type) => [type, strings.housingTypes[type]]),
      );
    case 'rating':
      return select('', [
        ['', strings.noValue],
        ...ratings.map((rating) => [rating, strings.ratings[rating]] as const),
      ]);
    case 'note': {
      // Notes can have several lines, which a plain field would join.
      const input = element('textarea');
      input.rows = 1;
      input.maxLength = MAX_NOTE_LENGTH;
      return input;
    }
    default: {
      const input = element('input');
      input.type = 'text';
      input.autocomplete = 'off';
      if (id in strings.fieldHints)
        input.placeholder = strings.fieldHints[id as keyof typeof strings.fieldHints];
      if (['price', 'area', 'rooms', 'year'].includes(id)) input.inputMode = 'decimal';
      if (id === 'url') input.inputMode = 'url';
      return input;
    }
  }
}
