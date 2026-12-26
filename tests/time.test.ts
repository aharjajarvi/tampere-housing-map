import { expect, it } from 'vitest';
import {
  clockBefore,
  finnishDate,
  finnishTimeToInstant,
  nextWeekday,
  selectableDates,
} from '../src/time';

it('converts Finnish time in winter, in summer and around the clock change', () => {
  const iso = (date: string, time: string) => finnishTimeToInstant(date, time).toISOString();
  expect(iso('2027-01-12', '08:00')).toBe('2027-01-12T06:00:00.000Z');
  expect(iso('2027-01-12', '00:30')).toBe('2027-01-11T22:30:00.000Z');
  // Clocks go from 03:00 to 04:00 on 28 March 2027.
  expect(iso('2027-03-28', '02:59')).toBe('2027-03-28T00:59:00.000Z');
  expect(iso('2027-03-28', '04:00')).toBe('2027-03-28T01:00:00.000Z');
  expect(iso('2027-04-01', '08:00')).toBe('2027-04-01T05:00:00.000Z');
  expect(() => finnishTimeToInstant('', '08:00')).toThrow(RangeError);
});

it('knows the date in Finland', () => {
  expect(finnishDate(new Date('2026-12-31T22:30:00Z'))).toBe('2027-01-01');
});

it('limits dates to the feed, without past days', () => {
  const feed = { validFrom: '2026-12-13', validTo: '2027-04-11' };
  expect(selectableDates(feed, '2026-12-25')).toEqual({ min: '2026-12-25', max: '2027-04-11' });
  expect(selectableDates(feed, '2026-12-01').min).toBe('2026-12-13');
  expect(selectableDates(feed, '2027-05-01').min).toBe('2026-12-13');
});

it('starts from the next weekday inside the range', () => {
  const range = { min: '2026-12-25', max: '2027-04-11' };
  expect(nextWeekday(range, '2026-12-25')).toBe('2026-12-28'); // Friday to Monday
  expect(nextWeekday(range, '2026-12-28')).toBe('2026-12-29');
  expect(nextWeekday(range, '2027-04-09')).toBe('2027-04-11'); // clamped
  expect(nextWeekday(range, '2026-11-02')).toBe('2026-12-28'); // not Christmas Day
});

it.each([
  ['2026-12-31', '2027-01-04'], // New Year's Day, then a weekend
  ['2027-01-05', '2027-01-07'], // Epiphany
  ['2027-03-25', '2027-03-30'], // Easter, on 28 March
  ['2027-05-05', '2027-05-07'], // Ascension Day
  ['2027-06-24', '2027-06-28'], // Midsummer Eve
  ['2028-04-13', '2028-04-18'], // Easter, on 16 April
  ['2028-12-05', '2028-12-07'], // Independence Day
])('passes over Finnish holidays after %s', (today, next) => {
  expect(nextWeekday({ min: '2026-01-01', max: '2029-12-31' }, today)).toBe(next);
});

it('counts clock times back, also past midnight', () => {
  expect(clockBefore('07:52', 39)).toBe('07:13');
  expect(clockBefore('00:10', 25)).toBe('23:45');
});
