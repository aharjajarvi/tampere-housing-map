import { describe, expect, it, vi } from 'vitest';
import type { OsmPlace } from '../pipeline/osm';
import { buildServices, typeOf, type CityLayer } from '../pipeline/services/convert';
import type { LonLat } from '../src/geo';
import { createLegend, servicePopup } from '../src/services';
import type { ServiceProperties } from '../src/services/types';

vi.mock('maplibre-gl', () => ({ Popup: vi.fn() }));

/** West of 23.7 is Nokia, east of 24 nothing, and Tampere lies between. */
const municipalityAt = ([lon]: LonLat) => (lon < 23.7 ? 'Nokia' : lon > 24 ? null : 'Tampere');
const inNokia: LonLat = [23.5, 61.5];
const inTampere: LonLat = [23.8, 61.5];

const osm = (tags: OsmPlace['tags'], position = inNokia): OsmPlace => ({ tags, position });

function cityLayer(
  properties: Partial<CityLayer['features'][number]['properties']> = {},
  position: LonLat | null = inTampere,
): CityLayer {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: position && { type: 'Point', coordinates: [...position] },
        properties: { NIMI: 'X', OSOITE: null, POSTITOIMIPAIKKA: null, URL: null, ...properties },
      },
    ],
  };
}

const build = (sources: Partial<Parameters<typeof buildServices>[0]>) =>
  buildServices(
    {
      groceries: [],
      amenities: [],
      citySchools: cityLayer({}, null),
      cityDaycares: cityLayer({}, null),
      ...sources,
    },
    municipalityAt,
  ).features.map(({ properties }) => properties);

describe('typeOf', () => {
  it.each([
    [{ amenity: 'school', name: 'Alhoniityn koulu' }, 'school'],
    [{ amenity: 'school', name: 'Kuhmoisten yhtenäiskoulun lukio' }, 'college'],
    [{ amenity: 'school', name: 'Koulutuskeskus Valo' }, 'college'],
    [{ amenity: 'school', name: 'Tredu Lempäälä' }, 'college'],
    [{ amenity: 'school', grades: '11-13' }, 'college'],
    [{ amenity: 'school' }, 'school'],
    [{ amenity: 'clinic', name: 'Kuhmoisten terveysasema' }, 'health'],
    [{ amenity: 'clinic', name: 'Neurologian poliklinikka' }, null],
    [{ amenity: 'clinic', name: 'Terveystalo' }, null],
    [{ amenity: 'hospital', name: 'Valkeakosken sairaala' }, 'health'],
    [{ amenity: 'dentist' }, null],
  ])('sorts %j as %s', (tags, expected) => {
    expect(typeOf(tags)).toBe(expected);
  });
});

describe('buildServices', () => {
  it('takes daycares and comprehensive schools of Tampere from the city only', () => {
    const places = build({
      amenities: [
        osm({ amenity: 'kindergarten', name: 'Closed' }, inTampere),
        osm({ amenity: 'school', name: 'Vanha koulu' }, inTampere),
        osm({ amenity: 'school', name: 'Kalevan lukio' }, inTampere),
        osm({ amenity: 'kindergarten', name: 'Nokian päiväkoti' }),
      ],
      citySchools: cityLayer({ NIMI: 'Kalevan koulu' }),
      cityDaycares: cityLayer({ NIMI: 'In Nokia' }, inNokia),
    });
    expect(places.map(({ type, name }) => [type, name])).toEqual([
      ['school', 'Kalevan koulu'],
      ['college', 'Kalevan lukio'],
      ['daycare', 'Nokian päiväkoti'],
    ]);
  });

  it('reads what the city tells of a place', () => {
    const [school] = build({
      citySchools: cityLayer({
        NIMI: 'Atalan  koulu ',
        OSOITE: 'Katu 2 ',
        POSTITOIMIPAIKKA: 'Tampere',
        URL: '<a href=https://www.tampere.fi/atala target="_blank">https://www.tampere.fi/atala</a>',
        LUOKAT: '1-6',
      }),
    });
    expect(school).toEqual({
      id: 0,
      type: 'school',
      name: 'Atalan koulu',
      address: 'Katu 2, Tampere',
      url: 'https://www.tampere.fi/atala',
      grades: '1-6',
      hasEveningCare: false,
    });
  });

  it('keeps no link but to a web page', () => {
    const websites = ['javascript:alert(1)', 'www.example.fi', 'http://example.fi'];
    const places = build({
      groceries: websites.map((website, index) => osm({ name: String(index), website })),
    });
    expect(places.map(({ url }) => url)).toEqual([null, null, 'http://example.fi']);
  });

  it('tells shops of a chain apart, and shows one mapped twice once', () => {
    const [lon, lat] = inNokia;
    const places = build({
      groceries: [
        osm({ name: 'K-Market', branch: 'Kumpula' }),
        osm({ name: 'Sale' }),
        osm({ name: 'Sale' }, [lon, lat + 0.001]),
        osm({ name: 'Sale' }, [lon, lat + 0.01]),
        osm({}),
        osm({}),
      ],
    });
    expect(places.map(({ name }) => name)).toEqual([
      'K-Market Kumpula',
      'Sale',
      'Sale',
      null,
      null,
    ]);
  });

  it('leaves out what is outside the study area', () => {
    expect(build({ groceries: [osm({ name: 'Far' }, [24.5, 61.5])] })).toEqual([]);
  });

  it('fails when a layer of the city is empty', () => {
    const citySchools: CityLayer = { type: 'FeatureCollection', features: [] };
    expect(() => build({ citySchools })).toThrow('no places');
  });
});

describe('services on the map', () => {
  const daycare: ServiceProperties = {
    id: 1,
    type: 'daycare',
    name: 'Atalan päiväkoti',
    address: 'Katu 2, Tampere',
    url: 'https://example.fi/',
    grades: null,
    hasEveningCare: true,
  };

  it('describes a place, and lets it be chosen', () => {
    const onStartHere = vi.fn();
    const popup = servicePopup(daycare, onStartHere);
    const texts = [...popup.children].map(({ textContent }) => textContent);
    expect(texts).toEqual([
      'Atalan päiväkoti',
      'Daycare, evening or shift care',
      'Katu 2, Tampere',
      'Website',
      'Choose this place',
    ]);
    popup.querySelector('button')?.click();
    expect(onStartHere).toHaveBeenCalledOnce();
  });

  it('calls a place without a name by its type, once', () => {
    const unnamed = { ...daycare, name: null, address: null, url: null, hasEveningCare: false };
    const popup = servicePopup(unnamed, vi.fn());
    expect([...popup.children].map(({ textContent }) => textContent)).toEqual([
      'Daycare',
      'Choose this place',
    ]);
  });

  it('shows and hides single types', () => {
    const onChange = vi.fn((shown: ReadonlySet<string>) => [...shown]);
    const legend = createLegend(onChange);
    // Only a box on the page reports a click as a change.
    document.body.replaceChildren(legend);
    const [, daycares] = legend.querySelectorAll('input');
    daycares?.click();
    daycares?.click();
    const [without, all] = onChange.mock.results.map(({ value }) => value as string[]);
    expect(without).toEqual(['grocery', 'school', 'college', 'health', 'pharmacy']);
    expect(all).toHaveLength(6);
  });
});
