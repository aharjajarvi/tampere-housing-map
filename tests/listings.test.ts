import { latLngToCell } from 'h3-js';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { copiedPage } from '../src/listings/copiedPage';
import { MotisGeocoder, parseAddress, pickMatch } from '../src/listings/geocode';
import { createHomesPanel } from '../src/listings/panel';
import { describeHome, groupByPosition, rankHomes } from '../src/listings/rank';
import { loadListings, mergeAds, saveListings } from '../src/listings/store';
import type { Ad, Listing } from '../src/listings/types';
import type { ScoredHome } from '../src/score';
import { homeCriteria, nearestPlace } from '../src/score/homes';
import type { Criterion, Place } from '../src/score/view';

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

const ad = (change: Partial<Ad> = {}): Ad => ({
  kind: 'rent',
  address: 'Kokeilutie 2, Mallila, Tampere',
  priceEur: 800,
  areaM2: 50,
  rooms: 2,
  layout: '2h + k',
  housingType: 'flat',
  buildYear: 1990,
  available: 'now',
  url: null,
  ...change,
});
const listing = (id: string, change: Partial<Listing> = {}): Listing => ({
  ...ad(),
  id,
  source: 'test',
  position: [23.8, 61.5],
  accuracy: 'building',
  firstSeen: '2026-12-25',
  lastSeen: '2026-12-25',
  ...change,
});

describe('copiedPage', () => {
  it('reads every ad, without names of landlords', () => {
    const ads = copiedPage.read(TEXT, '');
    expect(ads).toEqual([
      {
        kind: 'rent',
        address: 'Esimerkkikuja 7 D, Mallila, Tampere',
        priceEur: 1045.5,
        areaM2: 57.5,
        rooms: 2,
        layout: '2h + k + s',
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
        housingType: 'terraced',
        buildYear: null,
        available: 'now',
        url: null,
      },
    ]);
    expect(JSON.stringify(ads)).not.toContain('Meikäläinen');
  });

  it('finds nothing in other text, or in ads without a rent', () => {
    expect(copiedPage.read('Hello | world\nSome, text', '')).toEqual([]);
    expect(copiedPage.read(TEXT.replaceAll('€/kk', '€'), '')).toEqual([]);
  });

  it('takes links from the formatted copy, by address and then order', () => {
    const html = `
      <a href="https://example.com/12">Esimerkkikuja 7 Das</a>
      <a href="https://example.com/1"><h3>Esimerkkikuja 7  D</h3> Mallila</a>
      <a href="javascript:alert(1)">Kokeilutie 2</a>
      <a href="https://example.com/2">Kokeilutie 2 Mallila</a>
      <a href="https://example.com/3">Kokeilutie 2 Mallila</a>`;
    const second = TEXT.slice(TEXT.indexOf('Kokeilutie'));
    expect(copiedPage.read(TEXT + second, html).map(({ url }) => url)).toEqual([
      'https://example.com/1',
      'https://example.com/2',
      'https://example.com/3',
    ]);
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

  it('looks up a home again when its ad has another address', () => {
    const url = 'https://example.com/1';
    const moved = ad({ url, address: 'Toinen tie 1, Tampere' });
    expect(mergeAds([listing('a', { url })], [moved], how).listings[0]?.position).toBeNull();
  });
});

describe('saved homes', () => {
  it('survive a reload, except damaged ones', () => {
    let saved = '';
    const homes = [listing('a'), listing('b', { position: null, accuracy: null })];
    expect(saveListings({ setItem: (_, value) => (saved = value) }, homes)).toBe(true);
    expect(loadListings({ getItem: () => saved })).toEqual(homes);
    const bad = [{ ...homes[0], url: 'javascript:alert(1)' }, { ...homes[0], position: [1] }, 5];
    expect(loadListings({ getItem: () => JSON.stringify(bad) })).toEqual([]);
    expect(loadListings({ getItem: () => '{' })).toEqual([]);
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
    label: id,
    brief: id,
    settings,
    valueAt: () => value,
    describe: String,
    summarize: String,
  });
  const cell = latLngToCell(61.5, 23.8, 9);
  const place: Place = {
    cell,
    position: [23.8, 61.5],
    postalCode: '33100',
    municipality: 'Tampere',
    metres: { green: 0, forest: 0, lake: 0, grocery: 0 },
    groceryName: null,
    areaName: '',
  };
  const scored = (score: number): ScoredHome => ({
    scored: { place, result: { status: 'scored', score, parts: [] } },
    criteria: [],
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
    const own = homeCriteria(criteria, { kind: 'rent', perM2: 15 });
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
      '766.60 €/month · 50 m² · 2h + k · built 1990 · free 1 Feb 2027',
    );
    expect(describeHome(home, true)).toBe('766.60 €/month · 50 m² · 1990');
  });
});

describe('createHomesPanel', () => {
  it('passes on what was pasted, and shows the ranking', () => {
    const container = document.createElement('section');
    const onImport = vi.fn();
    const onSelect = vi.fn();
    const none = () => undefined;
    const panel = createHomesPanel(container, {
      onImport,
      onSelect,
      onPoint: none,
      onRemoveAll: none,
      onRent: none,
      onRetry: none,
      onCancelPicking: none,
    });
    const input = container.querySelector('textarea');
    if (!input) throw new Error('no input');
    input.value = 'text';
    container.querySelector('button')?.click();
    expect(onImport).toHaveBeenCalledWith('text', '');
    panel.showImported('none', false);
    expect(input.value).toBe('text');
    panel.showImported('done', true);
    expect(input.value).toBe('');

    const row = { rank: 1, address: 'Tie 1', facts: '800 €', result: '70', remark: 'street only' };
    panel.show({
      rows: [{ ...row, id: 'a' }],
      selected: 'a',
      messages: ['1 ranked'],
      needsRent: false,
      canRetry: false,
      picking: null,
    });
    const item = container.querySelector<HTMLButtonElement>('li button');
    expect(item?.textContent).toBe('1Tie 1800 €street only70');
    expect(item?.getAttribute('aria-current')).toBe('true');
    item?.click();
    expect(onSelect).toHaveBeenCalledWith('a');
  });
});
