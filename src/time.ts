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

/** The first Monday to Friday after `today` that can be chosen. */
export function nextWeekday({ min, max }: DateRange, today: string): string {
  const day = new Date(`${today}T00:00:00Z`);
  do {
    day.setUTCDate(day.getUTCDate() + 1);
  } while (day.getUTCDay() === 0 || day.getUTCDay() === 6);
  const date = day.toISOString().slice(0, 10);
  return date < min ? min : date > max ? max : date;
}

/** `date` is a plain YYYY-MM-DD calendar date, so it must not shift by time zone. */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
}
