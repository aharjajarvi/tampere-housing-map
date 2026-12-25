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
import { areaAt, latestPrices } from '../src/prices/lookup';
import { createPricePanel } from '../src/prices/panel';
import type { PostalAreaCollection, PriceTable } from '../src/prices/types';
import { createTrend, priceScale } from '../src/prices/trend';
import { colorOf } from '../src/quantiles';
import { colorScale } from '../src/prices/scale';
import { describeArea, shadeAreas, type PriceView } from '../src/prices/view';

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
  sizeM2: null,
});

describe('colorScale', () => {
  const measure = (values: (number | null)[]) =>
    saleMeasure({
      updated: '',
      periods: ['2024', '2025'],
      areas: Object.fromEntries(
        values.map((price, i) => [i, { flat1: { price: [100, price], count: [9, 9] } }]),
      ),
    });

  it('spreads the newest prices over all colours, cheapest lightest', () => {
    const values = [2000, 2100, 2200, 2300, 2400, 5000];
    const scale = colorScale(measure([...values, null]), 'flat1');
    expect(scale.colors).toEqual(prices.colors);
    expect(values.map((price) => colorOf(price, scale))).toEqual(prices.colors);
    for (const limit of scale.breaks) expect(limit % prices.saleBreakStep).toBe(0);
  });

  it('counts a limit as the higher class', () => {
    const scale = { breaks: [1500], colors: ['low', 'high'] };
    expect(colorOf(1499, scale)).toBe('low');
    expect(colorOf(1500, scale)).toBe('high');
  });

  it('uses both ends of the range for few prices, and copes with one or none', () => {
    const { colors } = colorScale(measure([2000, 2050]), 'flat1');
    expect(colors).toEqual([prices.colors[0], prices.colors.at(-1)]);
    expect(colorScale(measure([2000]), 'flat1').colors).toHaveLength(1);
    expect(colorScale(measure([null]), 'flat1').colors).toHaveLength(1);
  });
});

it('gives no colour to areas without a price', () => {
  const colors = shadeAreas(areas, saleView('terraced', '2025')).features.map(
    ({ properties }) => properties.color,
  );
  expect(colors).toEqual([expect.any(String), undefined, undefined]);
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
  const view: PriceView = { measure: currentRent, type: 'flat1', period: '2026Q3', sizeM2: null };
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
  });

  it('switches to rents, which have no terraced houses, and dates the archive', () => {
    const { panel, selects, choose } = setUp();
    choose(1, 'terraced');
    choose(0, 'archived-rent');
    expect(panel.view).toMatchObject({ type: 'flat1', period: '2025Q4' });
    expect(selects[1]?.options).toHaveLength(3);
    expect(panel.element.textContent).toContain('nothing newer than 2025 Q4');
  });
});

describe('areaAt', () => {
  const ring = (west: number, south: number, size: number) => [
    [west, south],
    [west + size, south],
    [west + size, south + size],
    [west, south + size],
    [west, south],
  ];
  const map: PostalAreaCollection = {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        properties: areaProperties('outer'),
        geometry: { type: 'Polygon', coordinates: [ring(0, 0, 10), ring(4, 4, 2)] },
      },
      {
        type: 'Feature',
        properties: areaProperties('split'),
        geometry: { type: 'MultiPolygon', coordinates: [[ring(4, 4, 2)], [ring(20, 0, 5)]] },
      },
    ],
  };

  it('finds the area, minding holes and separate parts', () => {
    expect(areaAt(map, [1, 1])?.postalCode).toBe('outer');
    expect(areaAt(map, [5, 5])?.postalCode).toBe('split');
    expect(areaAt(map, [22, 1])?.postalCode).toBe('split');
    expect(areaAt(map, [15, 1])).toBeNull();
  });
});

it('takes the newest price that was published, with its period', () => {
  const table = buildPriceTable({ ...source, value: source.value.with(8, null) }, codes);
  expect(latestPrices(table, '33100')).toEqual({
    flat1: { price: 4000, count: 90, period: '2024' },
    terraced: { price: 2600, count: 7, period: '2025' },
  });
  expect(latestPrices(table, '33500')).toEqual({
    flat1: { price: 3818, count: 51, period: '2025' },
  });
  expect(latestPrices(table, '99999')).toEqual({});
  expect(latestPrices(rentTable('2026Q3'), '33100').flat1?.price).toBe(21.7);
});

describe('createTrend', () => {
  it('draws a line, and names the selected period', () => {
    const trend = createTrend();
    trend.update(areaProperties('33100'), saleView('flat1', '2024'));
    expect(trend.element.querySelectorAll('.trend-line')).toHaveLength(1);
    expect(trend.element.querySelector('.note')?.textContent).toBe('2024: 4,000 €/m², 90 sales');
    expect(trend.element.querySelectorAll('tr')).toHaveLength(2);
  });

  it('draws a lone price as a dot, and leaves out the withheld one', () => {
    const trend = createTrend();
    trend.update(areaProperties('33100'), saleView('terraced', '2024'));
    expect(trend.element.querySelector('.trend-line')).toBeNull();
    expect(trend.element.querySelectorAll('circle:not(.trend-marker)')).toHaveLength(1);
    expect(trend.element.querySelector<SVGElement>('.trend-marker')?.style.display).toBe('none');
  });

  it('says why there is no chart', () => {
    const trend = createTrend();
    trend.update(null, saleView('flat1', '2025'));
    expect(trend.element.textContent).toContain('Choose a place');
    trend.update(areaProperties('33500'), saleView('terraced', '2025'));
    expect(trend.element.textContent).toContain('No prices have been published');
    expect(trend.element.querySelector('svg')).toBeNull();
  });

  it('uses clean axis values around the prices', () => {
    expect(priceScale([2100, 4256]).ticks).toEqual([2000, 3000, 4000, 5000]);
    expect(priceScale([21.2, 21.78]).ticks).toEqual([21, 21.5, 22]);
    expect(priceScale([20]).ticks.length).toBeGreaterThan(1);
  });
});

it('calculates totals from the size, only where there is a price', () => {
  const view = { ...saleView('flat1', '2025'), sizeM2: 45.5 };
  expect(describeArea(areaProperties('33100'), view)).toMatch(/\nAbout 194,000 € for 45.5 m²$/);
  expect(describeArea(areaProperties('99999'), view)).toMatch(/\nNo data$/);
  if (!currentRent) throw new Error('no rent');
  const rent: PriceView = { measure: currentRent, type: 'flat1', period: '2026Q3', sizeM2: 30 };
  expect(describeArea(areaProperties('33100'), rent)).toContain('About 650 € a month for 30 m²');
});

it('reads the size, keeps it for other prices, and ignores impossible ones', () => {
  if (!currentRent) throw new Error('no rent');
  const panel = createPricePanel([sale, currentRent], vi.fn());
  panel.showTrend(areaProperties('33100'));
  const [input, measure] = [
    panel.element.querySelector('input'),
    panel.element.querySelector('select'),
  ];
  if (!input || !measure) throw new Error('no controls');
  const type = (value: string) => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  type('50');
  expect(panel.element.querySelector('.price-total')?.textContent).toBe(
    'About 213,000 € for 50 m²',
  );
  measure.value = 'rent';
  measure.dispatchEvent(new Event('input'));
  expect(panel.view.sizeM2).toBe(50);
  for (const value of ['', '0', '-5', '5000']) {
    type(value);
    expect(panel.view.sizeM2).toBeNull();
  }
});
