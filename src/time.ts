import { locale } from './language';

/** Calendar dates are YYYY-MM-DD and clock times HH:MM, both in Finnish time. */
const TIME_ZONE = 'Europe/Helsinki';

export interface DateRange {
  readonly min: string;
  readonly max: string;
}

export function finnishDate(instant = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE }).format(instant);
}

/** Converts a Finnish wall-clock time to an instant, minding daylight saving. */
export function finnishTimeToInstant(date: string, time: string): Date {
  const asUtc = Date.parse(`${date}T${time}:00Z`);
  if (Number.isNaN(asUtc)) throw new RangeError(`Invalid date or time: ${date} ${time}`);
  // The offset depends on the instant being looked for, so the first guess can be
  // wrong near a clock change; the second one is not.
  const guess = asUtc - offsetAt(asUtc);
  return new Date(asUtc - offsetAt(guess));
}

/** Milliseconds that Finnish time is ahead of UTC. */
function offsetAt(instant: number): number {
  const local = new Intl.DateTimeFormat('sv-SE', {
    timeZone: TIME_ZONE,
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(instant);
  return Date.parse(`${local.replace(' ', 'T')}Z`) - Math.floor(instant / 1000) * 1000;
}

/** Dates that can be chosen: the feed's validity, without days already past. */
export function selectableDates(
  feed: { validFrom: string; validTo: string },
  today: string,
): DateRange {
  const isCurrent = feed.validFrom <= today && today <= feed.validTo;
  return { min: isCurrent ? today : feed.validFrom, max: feed.validTo };
}

/** The first Monday to Friday after `today` that can be chosen and is no public holiday. */
export function nextWeekday({ min, max }: DateRange, today: string): string {
  let date = today < min ? min : addDays(today, 1);
  while (date <= max && isDayOff(date)) date = addDays(date, 1);
  return date < min ? min : date > max ? max : date;
}

export function isInRange(date: string, { min, max }: DateRange): boolean {
  return min <= date && date <= max;
}

export function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

/** Month and day of holidays with a fixed date. Christmas Eve has few departures too. */
const FIXED_HOLIDAYS = ['01-01', '01-06', '05-01', '12-06', '12-24', '12-25', '12-26'];
/** Days from Easter Sunday to Good Friday, Easter Monday and Ascension Day. */
const EASTER_HOLIDAYS = [-2, 1, 39];

/** Weekends, and the days when Finnish public transport runs a holiday timetable. */
function isDayOff(date: string): boolean {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay();
  if (weekday === 0 || weekday === 6) return true;
  if (FIXED_HOLIDAYS.includes(date.slice(5))) return true;
  // Midsummer Eve is the Friday between 19 and 25 June.
  if (weekday === 5 && '06-19' <= date.slice(5) && date.slice(5) <= '06-25') return true;
  const easter = easterSunday(Number(date.slice(0, 4)));
  return EASTER_HOLIDAYS.some((days) => addDays(easter, days) === date);
}

/** By the anonymous Gregorian algorithm. */
function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const g = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - Math.floor(b / 4) - g + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${year}-${pad(Math.floor(n / 31))}-${pad((n % 31) + 1)}`;
}

/** For example "05:39", in Finnish time. Written the same in every language, as timetables do. */
export function finnishClock(instant: Date): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, timeStyle: 'short' }).format(
    instant,
  );
}

/** A clock time some minutes earlier, for example "07:13" for 39 minutes before "07:52". */
export function clockBefore(time: string, minutes: number): string {
  const [hours = 0, own = 0] = time.split(':').map(Number);
  const DAY = 24 * 60;
  const at = (((hours * 60 + own - minutes) % DAY) + DAY) % DAY;
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${pad(Math.floor(at / 60))}:${pad(at % 60)}`;
}

/** For example "Monday", in the language in use. */
export function weekdayName(date: string): string {
  return new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

/** `date` is a plain YYYY-MM-DD calendar date, so it must not shift by time zone. */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
}
