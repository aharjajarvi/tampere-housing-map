import { describe, expect, it, vi } from 'vitest';
import {
  buildAreaOf,
  buildPostalAreas,
  buildPriceTable,
  type JsonStat,
  type PostalAreaSourceCollection,
} from '../pipeline/prices/convert';
import { prices } from '../src/config';
import { rentMeasures, saleMeasure } from '../src/prices/measures';
import { createPricePanel } from '../src/prices/panel';
import type { PostalAreaCollection, PriceTable } from '../src/prices/types';
import { describeArea, priceColor, shadeAreas, type PriceView } from '../src/prices/view';

const index = (...codes: string[]) => ({
  category: { index: Object.fromEntries(codes.map((code, i) => [code, i])) },
});
const codes = {
  period: 'year',
  area: 'area',
  type: 'type',
  types: { flat1: '1', terraced: '5' },
  contents: 'contents',
  price: 'eur',
  count: 'n',
  fixed: { funding: 'free' },
};
const source: JsonStat = {
  updated: '2026-05-19T05:00:00Z',
  id: ['year', 'area', 'type', 'funding', 'contents'],
  size: [2, 2, 2, 1, 2],
  dimension: {
    year: index('2024', '2025'),
    area: index('33100', '33500'),
    type: index('1', '5'),
    funding: index('free'),
    contents: index('eur', 'n'),
  },
  value: [4000, 90, null, 4, 3700, 50, null, null, 4256, 97, 2600, 7, 3818, 51, null, null],
};

describe('buildPriceTable', () => {
  it('reads each cell, keeping suppressed prices as null with their count', () => {
    expect(buildPriceTable(source, codes)).toEqual({
      updated: source.updated,
      periods: ['2024', '2025'],
      areas: {
        '33100': {
          flat1: { price: [4000, 4256], count: [90, 97] },
          terraced: { price: [null, 2600], count: [4, 7] },
        },
        '33500': {
          flat1: { price: [3700, 3818], count: [50, 51] },
          terraced: { price: [null, null], count: [null, null] },
        },
      },
    });
  });

  it('fails when cells or codes are missing', () => {
    expect(() => buildPriceTable({ ...source, value: [1] }, codes)).toThrow('1 of 16');
    expect(() => buildPriceTable(source, { ...codes, price: 'x' })).toThrow('no "x"');
    expect(() => buildPriceTable(source, { ...codes, fixed: {} })).toThrow('"funding"');
  });
});

const square = [
  [23.7612345, 61.5],
  [23.77, 61.5],
  [23.77, 61.51],
  [23.7612345, 61.5],
];

it('builds postal areas, and fails when some are missing', () => {
  const input: PostalAreaSourceCollection = {
    type: 'FeatureCollection',
    numberMatched: 1,
    features: [
      {
        type: 'Feature',
        properties: { posti_alue: '33100', nimi: 'Tampere Keskus', kunta: '837' },
        geometry: { type: 'Polygon', coordinates: [square] },
      },
    ],
  };
  const [area] = buildPostalAreas(input, [{ code: '837', name: 'Tampere' }]).features;
  expect(area?.properties).toEqual({
    postalCode: '33100',
    name: 'Tampere Keskus',
    municipality: 'Tampere',
  });
  expect(area?.geometry.coordinates[0]?.[0]).toEqual([23.76123, 61.5]);
  expect(() => buildPostalAreas({ ...input, numberMatched: 2 }, [])).toThrow('1 of 2');
});

describe('buildAreaOf', () => {
  const item = (code: string, includes: string) => ({
    code,
    classificationItemNames: [{ name: `Tampere ${code}` }],
    explanatoryNotes: [{ includes: [includes] }],
  });

  it('reads the postal codes from the notes', () => {
    expect(buildAreaOf([item('1', '33100, 33180'), item('2', '33270')], ['1', '2'])).toEqual({
      '33100': { id: '1', name: 'Tampere 1' },
      '33180': { id: '1', name: 'Tampere 1' },
      '33270': { id: '2', name: 'Tampere 2' },
    });
  });

  it('fails when an area has no codes, or shares one', () => {
    expect(() => buildAreaOf([item('1', 'other')], ['1'])).toThrow('area 1');
    expect(() => buildAreaOf([item('1', '33100'), item('2', '33100')], ['1', '2'])).toThrow(
      'two areas',
    );
  });
});

const areaProperties = (postalCode: string) => ({ postalCode, name: 'X', municipality: 'Tampere' });
const areas: PostalAreaCollection = {
  type: 'FeatureCollection',
  features: ['33100', '33500', '99999'].map((postalCode) => ({
    type: 'Feature',
    properties: areaProperties(postalCode),
    geometry: { type: 'Polygon', coordinates: [square] },
  })),
};
const sale = saleMeasure(buildPriceTable(source, codes));
const saleView = (type: PriceView['type'], period: string): PriceView => ({
  measure: sale,
  type,
  period,
});

it('has one colour more than breaks, and counts a break as the higher class', () => {
  expect(prices.colors).toHaveLength(prices.saleBreaks.length + 1);
  expect(prices.colors).toHaveLength(prices.rentBreaks.length + 1);
  expect(priceColor(1499, prices.saleBreaks)).toBe(prices.colors[0]);
  expect(priceColor(1500, prices.saleBreaks)).toBe(prices.colors[1]);
  expect(priceColor(9000, prices.saleBreaks)).toBe(prices.colors.at(-1));
});

it('gives no colour to areas without a price', () => {
  const colors = shadeAreas(areas, saleView('terraced', '2025')).features.map(
    ({ properties }) => properties.color,
  );
  expect(colors).toEqual([prices.colors[3], undefined, undefined]);
});

it('tells withheld prices from missing ones, with the number of sales', () => {
  const text = (postalCode: string, view: PriceView) =>
    describeArea(areaProperties(postalCode), view);
  expect(text('33100', saleView('flat1', '2025'))).toBe('33100 X, Tampere\n4,256 €/m², 97 sales');
  expect(text('33100', saleView('terraced', '2024'))).toContain('Price withheld, 4 sales');
  expect(text('33500', saleView('terraced', '2024'))).toMatch(/\nNo data$/);
  expect(text('99999', saleView('flat1', '2025'))).toMatch(/\nNo data$/);
});

const rentTable = (period: string): PriceTable => ({
  updated: '',
  periods: [period],
  areas: { '837_1': { flat1: { price: [21.7], count: [5512] } } },
  areaOf: { '33100': { id: '837_1', name: 'Tampere 1' } },
});
const [currentRent, archivedRent] = rentMeasures({
  current: rentTable('2026Q3'),
  archived: rentTable('2025Q4'),
});

it('finds rents through the larger area, and names it', () => {
  if (!currentRent) throw new Error('no rent');
  const view: PriceView = { measure: currentRent, type: 'flat1', period: '2026Q3' };
  expect(describeArea(areaProperties('33100'), view)).toContain(
    'Tampere 1: 21.70 €/m² a month, 5,512 tenancies',
  );
  expect(shadeAreas(areas, view).features[1]?.properties.color).toBeUndefined();
});

describe('createPricePanel', () => {
  function setUp() {
    if (!currentRent || !archivedRent) throw new Error('no rent');
    const onChange = vi.fn();
    const panel = createPricePanel([sale, currentRent, archivedRent], onChange);
    const selects = [...panel.element.querySelectorAll('select')];
    const choose = (position: number, value: string) => {
      const select = selects[position];
      if (!select) throw new Error('no select');
      select.value = value;
      select.dispatchEvent(new Event('input'));
    };
    return { panel, onChange, selects, choose };
  }

  it('starts from the newest sale prices and reports changes', () => {
    const { panel, onChange, choose } = setUp();
    expect(panel.view).toMatchObject({ type: 'flat1', period: '2025' });
    choose(1, 'terraced');
    choose(2, '2024');
    expect(panel.view).toMatchObject({ measure: sale, type: 'terraced', period: '2024' });
    expect(onChange).toHaveBeenCalledTimes(2);
    expect(panel.element.textContent).toContain('2,000–2,500');
  });

  it('switches to rents, which have no terraced houses, and dates the archive', () => {
    const { panel, selects, choose } = setUp();
    choose(1, 'terraced');
    choose(0, 'archived-rent');
    expect(panel.view).toMatchObject({ type: 'flat1', period: '2025Q4' });
    expect(selects[1]?.options).toHaveLength(3);
    expect(panel.element.textContent).toContain('nothing newer than 2025 Q4');
    expect(panel.element.textContent).toContain('13–15');
  });
});
