import { expect, it } from 'vitest';
import { formatUrlState, parseUrlState, type UrlState } from '../src/urlState';

const state: UrlState = {
  view: { center: [23.761, 61.4981], zoom: 12.5 },
  origin: [23.77576, 61.50129],
  second: [23.8505, 61.4505],
  settings: {
    maxMinutes: 45,
    date: '2027-01-12',
    time: '03:00',
    arriveBy: true,
    typical: true,
    bands: false,
    transfers: false,
  },
  visibleLayers: ['coverage', 'transit-lines'],
};

it('writes a readable address and reads it back', () => {
  const hash = formatUrlState(state);
  expect(hash).toBe(
    '#map=12.50/61.49810/23.76100&place=61.50129/23.77576&place2=61.45050/23.85050&max=45' +
      '&arrive=2027-01-12T03:00&typical=1&bands=0&transfers=0&layers=coverage,transit-lines',
  );
  expect(parseUrlState(hash)).toEqual(state);
});

it('keeps "no place" and "no layers" apart from missing values', () => {
  const parsed = parseUrlState(formatUrlState({ ...state, origin: null, visibleLayers: [] }));
  expect(parsed.origin).toBeUndefined();
  // The second place has no meaning without the first.
  expect(parsed.second).toBeUndefined();
  expect(parsed.visibleLayers).toEqual([]);
  expect(parseUrlState('')).toEqual({ settings: {} });
});

it('ignores malformed values one by one', () => {
  const hash =
    '#map=12/abc/23&place=61.5&max=47&depart=2027-13-45T25:00&bands=maybe&layers=coverage';
  expect(parseUrlState(hash)).toEqual({ settings: {}, visibleLayers: ['coverage'] });
  expect(parseUrlState('#place=/&map=99/61/23')).toEqual({ settings: {} });
  expect(parseUrlState('#depart=T07:15').settings).toEqual({ time: '07:15' });
});
