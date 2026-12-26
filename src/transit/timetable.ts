import { dayParts, longestGapHours } from '../config';
import { addDays, nextWeekday, type DateRange } from '../time';
import type { LineDepartures, StopTimetable } from './types';

/** The dates a timetable covers. */
export function coveredDates({ from, days }: StopTimetable): DateRange {
  return { min: from, max: addDays(from, days.length - 1) };
}

/** Departures of a calendar day. Empty on a day without any, or outside the timetable. */
export function departuresOn(timetable: StopTimetable, date: string): readonly LineDepartures[] {
  const day = Math.round((Date.parse(date) - Date.parse(timetable.from)) / 86_400_000);
  const pattern = timetable.days[day];
  return pattern === undefined ? [] : (timetable.patterns[pattern] ?? []);
}

/** Departures on a day, against what is most common on that day of the week. */
export interface Usual {
  readonly count: number;
  readonly usualCount: number;
  /** Not so on holidays and in school holidays, when much less can run. */
  readonly isUsual: boolean;
}

/** Share by which a usual day may differ, as single departures come and go. */
const USUAL_MARGIN = 0.1;

export function compareWithUsual(timetable: StopTimetable, date: string): Usual {
  const count = countOn(timetable, date);
  const { min, max } = coveredDates(timetable);
  const weekday = (Date.parse(date) - Date.parse(min)) / 86_400_000;
  const times = new Map<number, number>();
  for (let day = addDays(min, ((weekday % 7) + 7) % 7); day <= max; day = addDays(day, 7)) {
    const found = countOn(timetable, day);
    times.set(found, (times.get(found) ?? 0) + 1);
  }
  const [usual] = [...times].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const usualCount = usual?.[0] ?? count;
  return {
    count,
    usualCount,
    isUsual: Math.abs(count - usualCount) <= usualCount * USUAL_MARGIN,
  };
}

function countOn(timetable: StopTimetable, date: string): number {
  return departuresOn(timetable, date).reduce((sum, { minutes }) => sum + minutes.length, 0);
}

/** The next weekday with about as many departures as usual, or else simply the next one. */
export function nextUsualWeekday(
  timetable: StopTimetable,
  dates: DateRange,
  today: string,
): string {
  const next = nextWeekday(dates, today);
  for (let date = next; ;) {
    if (compareWithUsual(timetable, date).isUsual) return date;
    const later = nextWeekday(dates, date);
    if (later <= date) return next;
    date = later;
  }
}

/** How often something leaves in a part of the day. */
export type Frequency =
  | { readonly kind: 'none' }
  /** Too seldom for an interval to mean much. */
  | { readonly kind: 'count'; readonly count: number }
  | { readonly kind: 'interval'; readonly minutes: number };

export interface Service {
  readonly count: number;
  readonly first: number;
  readonly last: number;
  /** In the order of `dayParts`. */
  readonly frequencies: readonly Frequency[];
  /** Longest wait in the daytime, for someone who comes to the stop at any moment. */
  readonly longestGap: number;
}

/** Sums up departures, given in minutes after midnight and in order. Null without any. */
export function describeService(minutes: readonly number[]): Service | null {
  const [first, last] = [minutes[0], minutes.at(-1)];
  if (first === undefined || last === undefined) return null;
  return {
    count: minutes.length,
    first,
    last,
    frequencies: dayParts.map(({ hours }) => {
      let length = 0;
      let count = 0;
      for (const [from, to] of hours) {
        length += (to - from) * 60;
        count += minutes.filter((minute) => minute >= from * 60 && minute < to * 60).length;
      }
      if (count === 0) return { kind: 'none' };
      const interval = Math.round(length / count);
      return interval > 60 ? { kind: 'count', count } : { kind: 'interval', minutes: interval };
    }),
    longestGap: longestGap(minutes),
  };
}

function longestGap(minutes: readonly number[]): number {
  const [from, to] = longestGapHours.map((hour) => hour * 60) as [number, number];
  let previous = from;
  let longest = 0;
  for (const minute of minutes) {
    if (minute < from || minute > to) continue;
    longest = Math.max(longest, minute - previous);
    previous = minute;
  }
  return Math.max(longest, to - previous);
}

/** For example "05:09". */
export function clock(minutes: number): string {
  return `${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`;
}

export function twoDigits(value: number): string {
  return String(value).padStart(2, '0');
}
