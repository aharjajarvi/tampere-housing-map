import { latLngToCell } from 'h3-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MotisGeocoder, parseAddress, pickMatch } from '../src/listings/geocode';
import { decodeText, localCsvStyle, mergeCsv, readCsv, toCsv } from '../src/listings/csvFile';
import { etuovi } from '../src/listings/etuovi';
import { oikotie } from '../src/listings/oikotie';
import { createAddDialog } from '../src/listings/addDialog';
import { createHomesPanel } from '../src/listings/panel';
import {
  describeHome,
  describeRank,
  groupByPosition,
  pricePerM2,
  rankHomes,
} from '../src/listings/rank';
import { isSameHome, mergeAds, parseListings } from '../src/listings/store';
import { aboveArea, columnsFor, createHomesTable, sortHomes } from '../src/listings/table';
import type { Listing } from '../src/listings/types';
import { createVerdict, passes, type RatingFilter } from '../src/listings/verdict';
import { vuokraovi } from '../src/listings/vuokraovi';
import type { ScoredHome } from '../src/score';
import { applyFilter, createFilterControls, noFilter } from '../src/listings/filters';
import {
  applyChange,
  createField,
  readField,
  textOf,
  type Change,
  type FieldId,
} from '../src/listings/fields';
import { homeCriteria, nearestPlace } from '../src/score/homes';
import type { Criterion, Place } from '../src/score/view';
import { fromFile, toFile } from '../src/shelf';
import { ad, listing, servicesAt400 } from './helpers';

/** Made up, in the form of a copied results page. */
const TEXT = `
Esimerkkikuja 7 D Mallila Tampere
Kerrostalo | 2h + k + s
Esimerkkikuja 7 D, Mallila, Tampere
Vuokra

1 045,50 €/kk
Koko

57,5 m²
Vuosi

1963
Uusi 7 vrk
Vapautuu 1.2.2027
Firma Oy
Kokeilutie 2 MALLILA TAMPERE
Rivitalo | 3H, K, terassi, S
Kokeilutie 2, MALLILA, TAMPERE
Vuokra

849 €/kk
Koko

72 m²
Vuosi

-
Heti vapaa
Matti Meikäläinen

Yksityinen vuokranantaja
`;

const filterView = {
  filter: noFilter,
  kind: 'rent',
  reach: { text: 'Within 30 min', canUse: true },
  result: '',
} as const;

describe('vuokraovi', () => {
  it('reads every ad, without names of landlords', () => {
    const ads = vuokraovi.read(TEXT, '');
    expect(ads).toEqual([
      {
        kind: 'rent',
        address: 'Esimerkkikuja 7 D, Mallila, Tampere',
        priceEur: 1045.5,
        areaM2: 57.5,
        rooms: 2,
        layout: '2h + k + s',
        floor: null,
        housingType: 'flat',
        buildYear: 1963,
        available: '2027-02-01',
        url: null,
      },
      {
        kind: 'rent',
        address: 'Kokeilutie 2, Mallila, Tampere',
        priceEur: 849,
        areaM2: 72,
        rooms: 3,
        layout: '3H, K, terassi, S',
        floor: null,
        housingType: 'terraced',
        buildYear: null,
        available: 'now',
        url: null,
      },
    ]);
    expect(JSON.stringify(ads)).not.toContain('Meikäläinen');
  });

  it('finds nothing in other text, or in ads without a rent', () => {
    expect(vuokraovi.read('Hello | world\nSome, text', '')).toEqual([]);
    expect(vuokraovi.read(TEXT.replaceAll('€/kk', '€'), '')).toEqual([]);
  });

  it('takes links from the formatted copy, by address and then order', () => {
    const html = `
      <a href="https://example.com/12">Esimerkkikuja 7 Das</a>
      <a href="https://example.com/1"><h3>Esimerkkikuja 7  D</h3> Mallila</a>
      <a href="javascript:alert(1)">Kokeilutie 2</a>
      <a href="https://example.com/2">Kokeilutie 2 Mallila</a>
      <a href="https://example.com/3">Kokeilutie 2 Mallila</a>`;
    const second = TEXT.slice(TEXT.indexOf('Kokeilutie'));
    expect(vuokraovi.read(TEXT + second, html).map(({ url }) => url)).toEqual([
      'https://example.com/1',
      'https://example.com/2',
      'https://example.com/3',
    ]);
  });
});

/** Made up, in the form of a copied Oikotie page. */
const OIKOTIE = `
KohdekuvaFirma Oy
Kokeilutie 2A, MALLILA, Tampere
1 200 € / kk
57,5 m²
Huoneita 2
Kerros
\u00a0
2/3
Kerrostalo, 1963
Kohdetta vuokraa

Matti Meikäläinen

Kohdekuva

Esimerkkikuja 7, Mallila, Tampere
849 € / kk
72 m²
Huoneita 3
Rivitalo
Kohdekuva
`;

describe('oikotie', () => {
  it('reads every ad, without names', () => {
    const ads = oikotie.read(OIKOTIE, '');
    expect(ads).toMatchObject([
      {
        address: 'Kokeilutie 2A, Mallila, Tampere',
        priceEur: 1200,
        areaM2: 57.5,
        rooms: 2,
        floor: '2/3',
        housingType: 'flat',
        buildYear: 1963,
      },
      {
        address: 'Esimerkkikuja 7, Mallila, Tampere',
        priceEur: 849,
        areaM2: 72,
        rooms: 3,
        floor: null,
        housingType: 'terraced',
        buildYear: null,
      },
    ]);
    expect(JSON.stringify(ads)).not.toMatch(/Meikäläinen|Firma/);
  });

  it('and the other reader leave each other’s pages alone', () => {
    expect(oikotie.read(TEXT, '')).toEqual([]);
    expect(vuokraovi.read(OIKOTIE, '')).toEqual([]);
    for (const text of [TEXT, OIKOTIE, OIKOTIE_SALE]) expect(etuovi.read(text, '')).toEqual([]);
    expect(vuokraovi.read(ETUOVI, '')).toEqual([]);
    expect(oikotie.read(ETUOVI, '')).toEqual([]);
  });

  it('reads homes for sale', () => {
    const ads = oikotie.read(OIKOTIE_SALE, '');
    expect(ads).toMatchObject([
      { kind: 'sale', address: 'Kokeilutie 2 A, Mallila, Tampere', priceEur: 144900, floor: '2' },
      { kind: 'sale', address: 'Esimerkkikuja 7, Mallila, Tampere', priceEur: 23114, floor: null },
    ]);
    expect(JSON.stringify(ads)).not.toMatch(/Meikäläinen|Firma/);
  });
});

/** Made up, in the form of a copied Oikotie page of homes for sale. */
const OIKOTIE_SALE = `
Kohdekuva

Kokeilutie 2 A, Mallila, Tampere
144 900 €
67,5 m²
Huoneita 3
Kerros
\u00a0
2
Kerrostalo, 1966
Kohdetta myy

Matti Meikäläinen

Firma Oy | Asumisoikeus
Kohdekuva
Esimerkkikuja 7, Mallila, Tampere
23 114 €
66,5 m²
Kerrostalo, 2002
`;

/** Made up, in the form of a copied Etuovi page. */
const ETUOVI = `
Property at Kokeilutie 2 A
Kohdetta myy
Matti Meikäläinen
Kokeilutie 2 A, Mallila, Tampere

Kerrostalo, 1966

3 h

Kerros 2/3

144 900 €

67,5 m²

LisänäkymäPohjapiirustus
Uusi 24 h
Toimiston logo
Property at Esimerkkikuja 7
Esimerkkikuja 7, Pikku-Mallila, Mallila, Tampere

Rivitalo

4 h + k + s

Kerroksia 1

99 000,50 €

80 m²

Nousu
Maija Meikäläinen

Yksityinen myyjä
`;

describe('etuovi', () => {
  it('reads every ad, without names', () => {
    const ads = etuovi.read(ETUOVI, '');
    expect(ads).toEqual([
      {
        kind: 'sale',
        address: 'Kokeilutie 2 A, Mallila, Tampere',
        priceEur: 144900,
        areaM2: 67.5,
        rooms: 3,
        layout: '',
        floor: '2/3',
        housingType: 'flat',
        buildYear: 1966,
        available: null,
        url: null,
      },
      {
        kind: 'sale',
        address: 'Esimerkkikuja 7, Pikku-Mallila, Mallila, Tampere',
        priceEur: 99000.5,
        areaM2: 80,
        rooms: 4,
        layout: '4 h + k + s',
        floor: null,
        housingType: 'terraced',
        buildYear: null,
        available: null,
        url: null,
      },
    ]);
    expect(JSON.stringify(ads)).not.toContain('Meikäläinen');
  });

  it('is known again on Oikotie, and keeps how many floors there are', () => {
    const how = { source: 'test', today: '2026-12-26' };
    const saved = mergeAds([], etuovi.read(ETUOVI, ''), how).listings;
    const { listings, added, known } = mergeAds(saved, oikotie.read(OIKOTIE_SALE, ''), how);
    expect({ added, known }).toEqual({ added: 1, known: 1 });
    expect(listings[0]?.floor).toBe('2/3');
  });
});

describe('mergeAds', () => {
  const how = { source: 'test', today: '2026-12-26' };

  it('adds new homes and knows old ones', () => {
    const saved = [listing('a')];
    const { listings, added, known } = mergeAds(saved, [ad(), ad(), ad({ areaM2: 51 })], how);
    expect({ added, known }).toEqual({ added: 1, known: 1 });
    expect(listings[0]).toMatchObject({ id: 'a', position: [23.8, 61.5], lastSeen: '2026-12-26' });
  });

  it('keeps flats that differ only in price apart, unless they have the same link', () => {
    expect(mergeAds([listing('a')], [ad({ priceEur: 810 })], how).added).toBe(1);
    const url = 'https://example.com/1';
    const { listings, added } = mergeAds(
      [listing('a', { url })],
      [ad({ priceEur: 810, url })],
      how,
    );
    expect(added).toBe(0);
    expect(listings).toMatchObject([{ id: 'a', priceEur: 810, accuracy: 'building' }]);
  });

  it('knows a home from another site, and keeps what each tells', () => {
    const saved = listing('a', { address: 'Tie 4A, Annala, Tampere', priceEur: 840.69 });
    const other = ad({
      address: 'Tie 4 A, Kaukajärvi, Tampere',
      priceEur: 841,
      layout: '',
      floor: '2/4',
      available: null,
    });
    const { listings, added } = mergeAds([saved], [other], { ...how, source: 'oikotie' });
    expect(added).toBe(0);
    expect(listings).toMatchObject([
      {
        address: saved.address,
        priceEur: 840.69,
        layout: '2h + k',
        floor: '2/4',
        available: 'now',
        position: saved.position,
      },
    ]);
    expect(mergeAds(listings, [ad({ ...other, floor: '3/4' })], how).added).toBe(1);
  });

  it('looks up a home again when its ad has another address', () => {
    const url = 'https://example.com/1';
    const moved = ad({ url, address: 'Toinen tie 1, Tampere' });
    expect(mergeAds([listing('a', { url })], [moved], how).listings[0]?.position).toBeNull();
  });
});

describe('saved homes', () => {
  it('from before there were floors are still read', () => {
    const old = { ...listing('a'), floor: undefined, source: 'copied-page' };
    expect(parseListings(JSON.parse(JSON.stringify([old])))?.[0]).toMatchObject({
      id: 'a',
      floor: null,
      source: 'vuokraovi',
    });
  });

  it('are read, except damaged ones and copies', () => {
    const homes = [listing('a'), listing('b', { position: null, accuracy: null })];
    expect(parseListings([...homes, homes[0]])).toEqual(homes);
    const bad = [{ ...homes[0], url: 'javascript:alert(1)' }, { ...homes[0], position: [1] }, 5];
    expect(parseListings(bad)).toEqual([]);
    expect(parseListings({ homes })).toBeNull();
  });
});

describe('ratings and notes', () => {
  const how = { source: 'test', today: '2026-12-27' };
  const rated = listing('a', { rating: 'maybe', note: 'Ask about the lift' });

  it('are filled in for homes saved before there were any', () => {
    const old = JSON.parse(
      JSON.stringify({ ...rated, rating: undefined, note: undefined }),
    ) as unknown;
    expect(parseListings([old])).toEqual([{ ...rated, rating: null, note: '' }]);
  });

  it('are reset when damaged, without losing the home', () => {
    const damaged = [{ ...rated, rating: 'great', note: 5 }];
    expect(parseListings(damaged)).toEqual([{ ...rated, rating: null, note: '' }]);
    const [long] = parseListings([{ ...rated, note: 'x'.repeat(3000) }]) ?? [];
    expect(long?.note).toHaveLength(2000);
  });

  it('are kept when the ad is pasted again', () => {
    const { listings, known } = mergeAds([rated], [ad({ buildYear: 1991 })], how);
    expect(known).toBe(1);
    expect(listings).toEqual([{ ...rated, buildYear: 1991, lastSeen: how.today }]);
  });

  it('go into an exported file and come back', () => {
    const file = toFile('homeLists', [{ name: 'Mine', content: [rated] }]);
    expect(fromFile('homeLists', file, parseListings)).toEqual([
      { name: 'Mine', content: [rated] },
    ]);
  });

  it('choose what is shown', () => {
    const shown = (filter: RatingFilter) =>
      ([null, 'yes', 'maybe', 'no'] as const).filter((rating) => passes({ rating }, filter));
    expect(shown('all')).toHaveLength(4);
    expect(shown('without-no')).toEqual([null, 'yes', 'maybe']);
    expect(shown('liked')).toEqual(['yes', 'maybe']);
  });

  it('are passed on as they are given, and a rating pressed again is taken back', () => {
    const onRating = vi.fn();
    const onNote = vi.fn();
    const { element, show } = createVerdict(rated, { onRating, onNote });
    show('maybe');
    const [yes, maybe] = element.querySelectorAll('button');
    expect(maybe?.getAttribute('aria-pressed')).toBe('true');
    yes?.click();
    maybe?.click();
    expect(onRating.mock.calls).toEqual([['yes'], [null]]);
    const input = element.querySelector('textarea');
    if (!input) throw new Error('no field');
    expect(input.value).toBe('Ask about the lift');
    input.value = 'Third floor';
    input.dispatchEvent(new Event('input'));
    expect(onNote).toHaveBeenCalledWith('Third floor');
  });
});

describe('address search', () => {
  const inTampere = [{ name: 'Tampere', adminLevel: 8 }];
  const wanted = { street: 'Sotilaankuja', number: '7', municipality: 'Tampere' };
  const at = (change: object) => ({ lat: 61, lon: 23, areas: inTampere, ...change });

  it('splits addresses', () => {
    expect(parseAddress('Vihilahdenkatu 16 B 3, Hatanpää, Tampere')).toEqual({
      street: 'Vihilahdenkatu',
      number: '16',
      municipality: 'Tampere',
    });
    expect(parseAddress('Keskustie, Tampere')?.number).toBe('');
    expect(parseAddress('Keskustie 5')).toBeNull();
  });

  it('refuses names that only look alike, and other municipalities', () => {
    expect(
      pickMatch(
        [
          at({ name: 'Sotilaankatu 7', street: 'Sotilaankatu', houseNumber: '7' }),
          at({ name: 'Sotilaankuja', areas: [{ name: 'Orivesi', adminLevel: 8 }] }),
          at({ name: 'Sotilaankuja 71', street: 'Sotilaankuja', houseNumber: '71' }),
        ],
        wanted,
      ),
    ).toBeNull();
  });

  it('prefers the building over its street', () => {
    const street = at({ name: 'Sotilaankuja' });
    const building = at({ lat: 62, street: 'Sotilaankuja', houseNumber: '7 A' });
    expect(pickMatch([street], wanted)).toEqual({ position: [23, 61], accuracy: 'street' });
    expect(pickMatch([street, building], wanted)).toEqual({
      position: [23, 62],
      accuracy: 'building',
    });
  });

  describe('of the engine', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('falls back to the street', async () => {
      const ask = vi.fn((url: string) =>
        Promise.resolve(Response.json(url.includes('+7') ? [] : [at({ name: 'Sotilaankuja' })])),
      );
      vi.stubGlobal('fetch', ask);
      const found = await new MotisGeocoder('http://engine/').find('Sotilaankuja 7 D, Tampere');
      expect(found?.accuracy).toBe('street');
      expect(ask.mock.calls[0]?.[0]).toBe(
        'http://engine/api/v1/geocode?text=Sotilaankuja+7%2C+Tampere&type=ADDRESS',
      );
    });

    it('rejects when the engine has no address search', async () => {
      vi.stubGlobal('fetch', () => Promise.resolve(new Response('', { status: 404 })));
      await expect(new MotisGeocoder('http://engine').find('Tie 1, Tampere')).rejects.toThrow();
    });
  });
});

describe('ranking', () => {
  const settings = { enabled: true, weight: 1, ideal: 10, unacceptable: 20, ruleOut: false };
  const criterion = (id: string, value: number): Criterion => ({
    id,
    brief: id,
    settings,
    valueAt: () => value,
    summarize: String,
  });
  const cell = latLngToCell(61.5, 23.8, 9);
  const place: Place = {
    cell,
    position: [23.8, 61.5],
    postalCode: '33100',
    municipality: 'Tampere',
    metres: { green: 0, forest: 0, lake: 0 },
    services: servicesAt400(),
    areaName: '',
  };
  const scored = (score: number): ScoredHome => ({
    scored: { place, result: { status: 'scored', score, parts: [] } },
    criteria: [],
    areaPrice: 20,
  });

  it('puts the best first and homes without a score last', () => {
    const scores: Record<string, number> = { a: 50.2, b: 80, c: 49.9 };
    const homes = rankHomes(
      ['x', 'a', 'b', 'c'].map((id) => listing(id)),
      ({ id }) => {
        const score = scores[id];
        return score === undefined ? null : scored(score);
      },
    );
    expect(homes.map(({ listing: { id }, rank }) => [id, rank])).toEqual([
      ['b', 1],
      ['a', 2],
      ['c', 2],
      ['x', null],
    ]);
  });

  it('leaves out homes rated "no" and puts them last', () => {
    const scores: Record<string, number> = { a: 90, b: 80, c: 70 };
    const homes = rankHomes(
      [listing('a', { rating: 'no' }), listing('b'), listing('x'), listing('c')],
      ({ id }) => {
        const score = scores[id];
        return score === undefined ? null : scored(score);
      },
    );
    expect(homes.map(({ listing: { id }, rank }) => [id, rank])).toEqual([
      ['b', 1],
      ['c', 2],
      ['x', null],
      ['a', null],
    ]);
  });

  it('tells how ranks change when a weight is moved a step', () => {
    const part = (id: string, points: number) => ({ id, value: 0, points, rulesOut: false });
    const criteria = [criterion('lake', 0), criterion('shop', 0)].map((each) => ({
      ...each,
      settings: { ...settings, weight: 2 },
    }));
    const points: Record<string, [number, number]> = { a: [90, 30], b: [30, 85], c: [10, 10] };
    const homes = rankHomes(
      ['a', 'b', 'c', 'x'].map((id) => listing(id)),
      ({ id }) => {
        const own = points[id];
        if (!own) return null;
        const parts = [part('lake', own[0]), part('shop', own[1])];
        const score = (own[0] + own[1]) / 2;
        const result = { status: 'scored', score, parts } as const;
        return { scored: { place, result }, criteria, areaPrice: null };
      },
    );
    expect(homes.map(describeRank)).toEqual(['1 (1–2)', '2 (1–2)', '3', null]);
  });

  it('sorts the table by any column, with unknown values last', () => {
    const homes = rankHomes(
      [
        listing('a', { floor: '2/5', areaM2: 40 }),
        listing('b', { floor: null, areaM2: 80 }),
        listing('c', { floor: '10/12', areaM2: 50, position: null }),
      ],
      ({ id }) => (id === 'c' ? null : scored(50)),
    );
    const order = (id: string, isDescending: boolean) => {
      const column = columnsFor(homes).find((candidate) => candidate.id === id);
      if (!column) throw new Error(id);
      return sortHomes(homes, column, isDescending).map((home) => home.listing.id);
    };
    expect(order('floor', false)).toEqual(['a', 'c', 'b']);
    expect(order('floor', true)).toEqual(['c', 'a', 'b']);
    expect(order('perM2', false)).toEqual(['b', 'c', 'a']);
    // 10 €/m² where the average is 20.
    expect(homes.map(aboveArea)).toEqual([0, -0.5, null]);
  });

  describe('in the table', () => {
    function show(homes: readonly Listing[]) {
      let saved = homes;
      const handlers = {
        onSelect: vi.fn(),
        onChange: vi.fn((id: string, change: Change) => {
          saved = saved.map((home) => (home.id === id ? applyChange(home, change) : home));
          update();
        }),
        onAdd: vi.fn((home: Listing) => {
          const same = saved.find((other) => isSameHome(other, home));
          if (same) return same;
          saved = [...saved, home];
          update();
          return null;
        }),
        onRemove: vi.fn((id: string) => {
          saved = saved.filter((home) => home.id !== id);
          update();
        }),
        onRemoveAll: vi.fn(),
        onPaste: vi.fn(),
        onExport: vi.fn(),
        onFilter: vi.fn(),
        onOpen: vi.fn(),
        onClose: vi.fn(),
      };
      const table = createHomesTable(document.createElement('span'), handlers);
      document.body.replaceChildren(table.element);
      // The dearer the worse.
      const update = () =>
        table.show({
          homes: rankHomes(saved, ({ priceEur }) => scored(100 - (priceEur ?? 0) / 100)),
          shown: new Set(saved.map(({ id }) => id)),
          filter: filterView,
          selected: null,
          kind: 'rent',
          reachOf: ({ id }) => ({ seconds: 600, text: `${id}: 10 min` }),
          colorOf: () => undefined,
          remarkOf: () => null,
        });
      update();
      table.open();
      const rows = () => [...table.element.querySelectorAll<HTMLElement>('tbody tr')];
      const order = () => rows().map(({ dataset }) => dataset.id);
      const field = (id: string, name: FieldId) => {
        const found = rows()
          .find(({ dataset }) => dataset.id === id)
          ?.querySelector<HTMLInputElement>(`[data-field="${name}"]`);
        if (!found) throw new Error(`no ${name} of ${id}`);
        return found;
      };
      const press = (input: HTMLElement, key: string, shiftKey = false) =>
        input.dispatchEvent(
          new KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }),
        );
      const click = (selector: string) =>
        table.element.querySelector<HTMLElement>(selector)?.click();
      const add = () =>
        [...table.element.querySelectorAll('button')]
          .find(({ textContent }) => textContent === 'Add a home')
          ?.click();
      return { table, handlers, rows, order, field, press, click, add, saved: () => saved };
    }
    const three = () => [
      listing('a', { priceEur: 700 }),
      listing('b', { priceEur: 800, address: 'Toinen tie 1, Tampere' }),
      listing('c', { priceEur: 900, address: 'Kolmas tie 1, Tampere' }),
    ];

    it('changes rents by keyboard alone, without a row moving', () => {
      const { order, field, press, rows, handlers } = show(three());
      field('a', 'price').focus();
      for (const rent of ['1500', '1400', '1300']) {
        const input = document.activeElement as HTMLInputElement;
        input.value = rent;
        press(input, 'Enter');
      }
      expect(handlers.onChange.mock.calls).toEqual([
        ['a', { priceEur: 1500 }],
        ['b', { priceEur: 1400 }],
        ['c', { priceEur: 1300 }],
      ]);
      expect(order()).toEqual(['a', 'b', 'c']);
      expect(rows().map((row) => row.querySelector('.column-score')?.textContent)).toEqual([
        '85',
        '86',
        '87',
      ]);
      expect(rows()[0]?.querySelector('.column-perM2')?.textContent).toBe('30.00');
      press(field('c', 'price'), 'Enter', true);
      expect(document.activeElement).toBe(field('b', 'price'));
    });

    it('marks what makes no sense, and brings back what was there with Esc', () => {
      const { table, field, press, handlers } = show(three());
      const price = field('a', 'price');
      price.focus();
      price.value = '99.000';
      press(price, 'Enter');
      expect(price.getAttribute('aria-invalid')).toBe('true');
      expect(table.element.querySelector('[role=alert]')?.textContent).toContain('above zero');
      expect(document.activeElement).toBe(price);
      const isKept = !press(price, 'Escape');
      expect(isKept).toBe(true);
      expect(price.value).toBe('700');
      expect(price.hasAttribute('aria-invalid')).toBe(false);
      // The second one is left to the box.
      expect(press(price, 'Escape')).toBe(true);
      expect(handlers.onChange).not.toHaveBeenCalled();
    });

    it('orders the rows anew by a title, and shows what follows from the address', () => {
      const { table, order, click, rows } = show([
        listing('a'),
        listing('b', { areaM2: 80, address: 'Toinen tie 1, Tampere' }),
      ]);
      click('[data-column=perM2]');
      expect(table.element.querySelector('[aria-sort=ascending]')?.textContent).toBe('€/m²');
      expect(order()).toEqual(['b', 'a']);
      [...table.element.querySelectorAll('button')]
        .find(({ textContent }) => textContent === 'Compare distances')
        ?.click();
      expect(rows()[0]?.textContent).toContain('b: 10 min');
    });

    it('adds a home once it has an address, unless it is there already', () => {
      const { table, add, order, field, press, handlers, saved } = show(three());
      add();
      const id = order().at(-1) ?? '';
      const address = field(id, 'address');
      expect(document.activeElement).toBe(address);
      for (const [name, text] of [
        ['price', '700'],
        ['area', '50'],
        ['address', 'kokeilutie 2'],
      ] as const) {
        const input = field(id, name);
        input.value = text;
        press(input, 'Enter');
      }
      expect(saved()).toHaveLength(3);
      expect(table.element.querySelector('[role=alert]')?.textContent).toContain('already');
      expect(table.element.querySelector('.is-repeated')?.getAttribute('data-id')).toBe('a');
      field(id, 'area').value = '51';
      press(field(id, 'area'), 'Enter');
      expect(saved().at(-1)).toMatchObject({ id, address: 'kokeilutie 2, Tampere', areaM2: 51 });
      expect(order()).toEqual(['a', 'b', 'c', id]);
      expect(handlers.onChange).not.toHaveBeenCalled();
    });

    it('takes a row away, brings it back in its place, and goes to a home', () => {
      const homes = three();
      const { table, rows, order, handlers, click } = show(homes);
      rows()[1]?.querySelector<HTMLElement>('.close')?.click();
      expect(order()).toEqual(['a', 'c']);
      const [first, second, third] = homes;
      if (!first || !second || !third) throw new Error('no homes');
      handlers.onAdd(second);
      expect(order()).toEqual(['a', 'b', 'c']);
      click('tbody .link');
      expect(handlers.onSelect).toHaveBeenCalledWith('a');
      expect(table.element.open).toBe(false);
    });
  });

  it('groups homes at one address', () => {
    const homes = [listing('a'), listing('b', { position: [23.9, 61.5] }), listing('c')];
    const groups = groupByPosition(rankHomes(homes, () => null));
    expect(groups.map((group) => group.map((home) => home.listing.id))).toEqual([
      ['a', 'c'],
      ['b'],
    ]);
  });

  it("scores by the home's own price, and not by availability", () => {
    const criteria = [criterion('lake', 1), criterion('price', 12), criterion('availability', 5)];
    const own = homeCriteria(criteria, { kind: 'rent', perM2: 15, rooms: 2 });
    expect(own.map(({ id }) => id)).toEqual(['lake', 'price']);
    expect(own[1]?.valueAt(place)).toBe(15);
    expect(own[1]?.summarize(15, place)).toBe('15.00 €/m²');
    expect(own[1]?.footnote?.(place)).toBe('area average 12');
  });

  it('uses the nearest residential hexagon, within reason', () => {
    const places = new Map([[cell, place]]);
    expect(nearestPlace(cell, places)).toBe(place);
    expect(nearestPlace(latLngToCell(61.503, 23.8, 9), places)).toBe(place);
    expect(nearestPlace(latLngToCell(61.55, 23.8, 9), places)).toBeUndefined();
  });

  it('describes a home', () => {
    const home = listing('a', { priceEur: 766.6, available: '2027-02-01' });
    expect(describeHome(home)).toBe(
      '766.60 €/month · 50 m² · 15.33 €/m² · 2h + k · built 1990 · free 1 Feb 2027',
    );
    expect(describeHome(home, true)).toBe('766.60 €/month · 50 m² · 15.33 €/m²');
  });

  it('does not take the payment for a right of occupancy for a price', () => {
    const sale = { kind: 'sale', areaM2: 70, available: null } as const;
    expect(pricePerM2(ad({ ...sale, priceEur: 48627 }))).toBeNull();
    expect(pricePerM2(ad({ ...sale, priceEur: 48627, housingType: 'detached' }))).not.toBeNull();
    expect(pricePerM2(ad({ ...sale, priceEur: 91000 }))).toBe(1300);
    expect(describeHome(listing('a', { ...sale, priceEur: 23114 }), true)).toBe(
      '23,114 € · 70 m² · probably right of occupancy',
    );
  });
});

describe('CSV files of homes', () => {
  const today = '2027-01-05';
  const options = { today, kind: 'rent' } as const;
  const homes = [
    listing('a', {
      note: 'Quiet; "sauna", \nsee again ',
      rating: 'yes',
      floor: '2/5',
      priceEur: 1045.5,
      url: 'https://www.vuokraovi.com/1',
    }),
    listing('b', { layout: '=1+1', address: 'Pitkäkatu 3, Kaleva, Tampere', rating: 'no' }),
    listing('c', { position: null, accuracy: null, available: '2027-02-01', kind: 'sale' }),
    // As "b", but another home.
    listing('d', { address: 'Pitkäkatu 3, Kaleva, Tampere', layout: '=1+1' }),
  ];
  const read = (text: string) => {
    const content = readCsv(text);
    if (!content) throw new Error('No homes');
    return content;
  };

  it('come back as they were, with ratings and notes, in the style of any country', () => {
    for (const decimal of [',', '.'] as const) {
      const { homes: found, skipped, unread } = read(toCsv(homes, { decimal }));
      expect([skipped, unread]).toEqual([0, 0]);
      expect(mergeCsv([], found, options)).toMatchObject({ listings: homes, added: 4 });
      expect(mergeCsv(homes, found, options)).toMatchObject({ same: 4, updated: 0, verdicts: 0 });
    }
    expect(localCsvStyle('fi').decimal).toBe(',');
    expect(localCsvStyle('en-GB').decimal).toBe('.');
  });

  it('hold nothing a spreadsheet would run', () => {
    const text = toCsv(homes, { decimal: ',' });
    expect(text).toContain(";'=1+1;");
    expect(text).toContain(';1045,5;');
    expect(text).not.toContain('2/5');
  });

  it('bring back changes, and ask before other ratings and notes are lost', () => {
    const changed = homes.map((home) => ({ ...home }));
    changed[0] = listing('a', { ...homes[0], rating: 'maybe', note: '' });
    changed[3] = listing('d', { ...homes[3], note: 'New' });
    const { homes: found } = read(toCsv(changed, { decimal: '.' }));
    const merged = mergeCsv(homes, found, options);
    expect(merged).toMatchObject({ added: 0, updated: 2, same: 2, verdicts: 1 });
    expect(merged.listings).toEqual(changed);
    const kept = mergeCsv(homes, found, { ...options, keepVerdicts: true });
    expect(kept.listings[0]).toEqual(homes[0]);
    // It had none to lose.
    expect(kept.listings[3]?.note).toBe('New');
  });

  it('look an address up again when it was changed', () => {
    const [home = listing('a')] = homes;
    const moved = { ...home, address: 'Uusikatu 1, Tampere' };
    const { homes: found } = read(toCsv([moved], { decimal: '.' }));
    expect(mergeCsv([home], found, options).listings[0]).toMatchObject({
      address: 'Uusikatu 1, Tampere',
      position: null,
      accuracy: null,
    });
  });

  it('can be made by hand, with few columns', () => {
    const {
      homes: found,
      skipped,
      unread,
    } = read(
      'Address;Price;Area_m2;Free;Rating;URL;extra\r\n' +
        'Kokeilutie 2, Tampere;1 234,5;57;1.2.2027;Maybe;javascript:alert(1);x\r\n' +
        ';500;;;;;\r\n;;;;;;\r\n',
    );
    expect([skipped, unread]).toEqual([1, 1]);
    const { listings, added } = mergeCsv([], found, options);
    expect(added).toBe(1);
    expect(listings[0]).toMatchObject({
      address: 'Kokeilutie 2, Tampere',
      kind: 'rent',
      priceEur: 1234.5,
      areaM2: 57,
      available: '2027-02-01',
      rating: 'maybe',
      url: null,
      note: '',
      source: 'csv',
      firstSeen: today,
    });
    expect(parseListings(listings)).toHaveLength(1);
    expect(read('address,price\n"A 1, B","249,000"').homes[0]?.details.priceEur).toBe(249_000);
  });

  it('do not lose what a saved home knows to a file without ids', () => {
    const saved = listing('a', { note: 'Mine', url: null });
    const { homes: found } = read(
      'address,kind,price,area_m2,layout,rating,note\n' +
        '"Kokeilutie 2, Mallila, Tampere",rent,800,50,2h + k,yes,',
    );
    expect(mergeCsv([saved], found, options).listings).toEqual([{ ...saved, rating: 'yes' }]);
  });

  it('are told from other files', () => {
    expect(readCsv('a,b\n1,2')).toBeNull();
    expect(readCsv('address\n"broken')).toBeNull();
    expect(readCsv('')).toBeNull();
    expect(read('address\n').homes).toEqual([]);
  });

  it('can be in the old encoding of Windows', () => {
    const bytes = Uint8Array.from([0x50, 0xe4, 0xe4]);
    expect(decodeText(bytes.buffer)).toBe('Pää');
    expect(decodeText(new TextEncoder().encode('Pää').buffer as ArrayBuffer)).toBe('Pää');
  });
});

describe('createAddDialog', () => {
  it('passes on what was pasted, and keeps it until something came of it', () => {
    const onPaste = vi.fn();
    const none = () => undefined;
    const box = createAddDialog({ onPaste, onFile: none, onType: none });
    document.body.append(box.element);
    box.open();
    const input = box.element.querySelector('textarea');
    if (!input) throw new Error('no input');
    input.value = 'text';
    box.element.querySelector<HTMLButtonElement>('.main')?.click();
    expect(onPaste).toHaveBeenCalledWith('text', '');
    box.showResult('none', false);
    expect(input.value).toBe('text');
    expect(box.element.open).toBe(true);
    box.showResult('done', true);
    expect(input.value).toBe('');
    expect(box.element.open).toBe(false);
  });
});

describe('createHomesPanel', () => {
  it('shows the ranking, with filters folded away', () => {
    const container = document.createElement('section');
    const onSelect = vi.fn();
    const none = () => undefined;
    const panel = createHomesPanel(container, document.createElement('div'), {
      onAdd: none,
      onSelect,
      onPoint: none,
      onTable: none,
      onFilter: none,
      onKind: none,
      onRetry: none,
    });
    const row = {
      rank: 1,
      address: 'Tie 1',
      facts: '800 €',
      result: '70',
      color: '#123456',
      rating: null,
      remark: 'street only',
    };
    const view = {
      rows: [{ ...row, id: 'a' }],
      hasHomes: true,
      hasLists: false,
      filter: { ...filterView, filter: { ...noFilter, rating: 'liked' as const } },
      selected: 'a',
      messages: ['1 ranked'],
      needsKind: null,
      canRetry: false,
    };
    panel.show(view);
    const item = container.querySelector<HTMLButtonElement>('li button');
    expect(item?.textContent).toBe('1Tie 1800 €street only70');
    expect(item?.getAttribute('aria-current')).toBe('true');
    item?.click();
    expect(onSelect).toHaveBeenCalledWith('a');

    const filter = container.querySelector<HTMLElement>('[aria-controls=home-filter]');
    expect(filter?.textContent).toBe('Filter (1)');
    expect(container.querySelector<HTMLElement>('.home-filter')?.hidden).toBe(true);
    filter?.click();
    expect(container.querySelector<HTMLElement>('.home-filter')?.hidden).toBe(false);

    panel.show({ ...view, rows: [] });
    expect(container.textContent).toContain('No home fits the filter.');
  });
});

describe('filters', () => {
  const reach = {
    of: ({ position }: Listing) => (position ? { seconds: position[0] * 60, text: '' } : null),
    maxSeconds: 1800,
  };
  const shown = (home: Listing, change: Partial<typeof noFilter>, times: typeof reach | null) => {
    const { isShown, isUnsure } = applyFilter(home, { ...noFilter, ...change }, times);
    return isUnsure ? 'unsure' : isShown;
  };

  it('take homes at the limits, and those with unknown values', () => {
    const area = { min: 50, max: 60 };
    const of = (areaM2: number | null) => shown(listing('a', { areaM2 }), { area }, null);
    expect([49, 50, 60, 61, null].map(of)).toEqual([false, true, true, false, 'unsure']);
  });

  it('keep rents and sale prices apart', () => {
    const price = { sale: { min: null, max: 200_000 }, rent: { min: null, max: 700 } };
    const of = (change: Partial<Listing>) => shown(listing('a', change), { price }, null);
    expect(of({ priceEur: 800 })).toBe(false);
    expect(of({ kind: 'sale', priceEur: 150_000 })).toBe(true);
    expect(of({ kind: 'sale', priceEur: 250_000 })).toBe(false);
    // The payment for a right of occupancy.
    expect(of({ kind: 'sale', priceEur: 20_000 })).toBe('unsure');
  });

  it('compare with the travel time wanted', () => {
    const of = (position: Listing['position'], times: typeof reach | null = reach) =>
      shown(listing('a', { position }), { isWithinReach: true }, times);
    expect([of([30, 61]), of([31, 61]), of([Infinity, 61])]).toEqual([true, false, false]);
    expect([of(null), of([99, 61], null)]).toEqual(['unsure', 'unsure']);
  });

  it('do not bring back a home that another filter hides', () => {
    const home = listing('a', { areaM2: null, rating: 'no' });
    expect(shown(home, { rating: 'liked', area: { min: 1, max: null } }, null)).toBe(false);
  });

  it('are read as they are typed, and cleared together', () => {
    const onFilter = vi.fn();
    const { element, show } = createFilterControls(onFilter);
    show(filterView);
    const [from, to] = element.querySelectorAll<HTMLInputElement>('.range-filter input');
    if (!from || !to) throw new Error('no fields');
    const type = (input: HTMLInputElement, text: string) => {
      input.value = text;
      input.dispatchEvent(new Event('input'));
    };
    type(to, '1 200,50');
    const filter = {
      ...noFilter,
      price: { ...noFilter.price, rent: { min: null, max: 1200.5 } },
    };
    expect(onFilter).toHaveBeenLastCalledWith(filter);
    show({ ...filterView, filter });
    expect(to.value).toBe('1 200,50');
    type(from, 'x');
    expect(from.getAttribute('aria-invalid')).toBe('true');
    element.querySelector('button')?.click();
    expect(onFilter).toHaveBeenLastCalledWith(noFilter);
    expect(from.value + to.value).toBe('');
  });
});

describe('fields of a home', () => {
  const read = (id: FieldId, text: string, home = listing('a')) => {
    const reading = readField(id, text, home);
    return 'problem' in reading ? 'refused' : reading.change;
  };

  it.each([
    ['price', '99 000', { priceEur: 99_000 }],
    ['area', '57,5', { areaM2: 57.5 }],
    ['floor', '2 / 5', { floor: '2/5' }],
    ['year', '1975', { buildYear: 1975 }],
    ['free', '1.2.2027', { available: '2027-02-01' }],
    ['free', 'Now', { available: 'now' }],
    ['url', 'https://example.com/1', { url: 'https://example.com/1' }],
    ['note', 'Two\n lines ', { note: 'Two\n lines ' }],
    ['rating', '', { rating: null }],
    ['price', ' ', { priceEur: null }],
    ['floor', '', { floor: null }],
  ] as const)('read the %s "%s"', (id, text, change) => {
    expect(read(id, text, listing('a', { floor: '3', rating: 'no', available: null }))).toEqual(
      change,
    );
  });

  it.each([
    ['price', '99.000'],
    ['area', '0'],
    ['floor', 'top'],
    ['year', '63'],
    ['free', '31.2.2027'],
    ['url', 'javascript:alert(1)'],
    ['url', 'http://example.com'],
    ['address', ' , '],
  ] as const)('refuse the %s "%s"', (id, text) => {
    expect(read(id, text)).toBe('refused');
  });

  it('leave alone what they would not accept when typed', () => {
    const home = listing('a', { priceEur: 1545.455, floor: 'P' });
    for (const id of ['price', 'floor'] as const)
      expect(read(id, textOf(id, home), home)).toEqual({});
  });

  it('add the municipality to an address without one', () => {
    const address = (text: string, home?: Listing) => read('address', text, home);
    expect(address(' Kokeilutie  3 ')).toEqual({ address: 'Kokeilutie 3, Tampere' });
    expect(address('Kokeilutie 3, Mallila')).toEqual({
      address: 'Kokeilutie 3, Mallila, Tampere',
    });
    expect(address('Kokeilutie 3, nokia')).toEqual({ address: 'Kokeilutie 3, Nokia' });
    const away = listing('a', { address: 'Tie 1, Akaa' });
    expect(address('Tie 2, Akaa', away)).toEqual({ address: 'Tie 2, Akaa' });
  });

  it('have a home looked up again when its address changed, but not for its district', () => {
    const home = listing('a');
    expect(applyChange(home, { address: 'Kokeilutie 3, Mallila, Tampere' }).position).toBeNull();
    expect(applyChange(home, { address: 'Kokeilutie 2, Tampere' }).position).not.toBeNull();
    expect(applyChange(home, { priceEur: 5 })).toEqual({ ...home, priceEur: 5 });
  });

  it('do not lose what is being typed when the home changes elsewhere', () => {
    const onChange = vi.fn();
    const field = createField('price', listing('a'), { onChange, onProblem: () => undefined });
    document.body.append(field.input);
    field.input.focus();
    field.input.value = '85';
    field.show(listing('a', { note: 'Other', position: null }));
    expect(field.input.value).toBe('85');
    field.input.blur();
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ priceEur: 85 });
    field.show(listing('a', { priceEur: 90 }));
    expect(field.input.value).toBe('90');
  });
});
