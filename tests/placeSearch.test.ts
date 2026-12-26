import { describe, expect, it } from 'vitest';
import { readPlaces } from '../src/routing/placeSearch';

describe('readPlaces', () => {
  const at = (name: string, municipality: string, more: object = {}) => ({
    type: 'PLACE',
    name,
    lat: 61.5,
    lon: 23.7,
    areas: [
      { name: municipality, adminLevel: 8 },
      { name: 'Keskusta', adminLevel: 10 },
    ],
    ...more,
  });

  it('gives places of the study area once each, those that begin as typed first', () => {
    const found = readPlaces(
      [
        at('Taco Koekatu', 'Tampere'),
        at('Koekatu 1', 'Turku'),
        at('Koekatu 1', 'Tampere'),
        at('Koekatu 1', 'Tampere'),
        at('Koekatu', 'Tampere', { type: 'STOP' }),
      ],
      'koe',
    );
    expect(found.map(({ name, detail }) => [name, detail])).toEqual([
      ['Koekatu 1', 'Keskusta, Tampere'],
      ['Koekatu', 'stop, Keskusta, Tampere'],
      ['Taco Koekatu', 'Keskusta, Tampere'],
    ]);
    expect(found[0]?.position).toEqual([23.7, 61.5]);
  });

  it('skips damaged results, and fails on something else than a list', () => {
    expect(readPlaces([{}, { ...at('Koekatu', 'Tampere'), areas: null }], 'koe')).toEqual([]);
    expect(() => readPlaces({ error: 'x' }, 'koe')).toThrow();
  });
});
