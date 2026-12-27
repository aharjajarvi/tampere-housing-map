import { describe, expect, it, vi } from 'vitest';
import {
  buildSports,
  pointsAlong,
  readSports,
  sportPoints,
  type LipasPage,
  type LipasSite,
} from '../pipeline/sports/convert';
import { distanceMetres, type LonLat } from '../src/geo';
import { sportPopup } from '../src/sports';

vi.mock('maplibre-gl', () => ({ Popup: vi.fn() }));

const point = (position: number[]): LipasSite['location']['geometries'] => ({
  features: [{ geometry: { type: 'Point', coordinates: position } }],
});
const track: LipasSite['location']['geometries'] = {
  features: [
    {
      geometry: {
        type: 'LineString',
        coordinates: [
          [23.8, 61.5, 120],
          [23.8, 61.501, 121],
        ],
      },
    },
  ],
};

let nextId = 1;
function site(
  code: number,
  {
    location,
    ...change
  }: Partial<Omit<LipasSite, 'location'>> & {
    location?: Partial<LipasSite['location']>;
  } = {},
): LipasSite {
  return {
    'lipas-id': nextId++,
    status: 'active',
    name: 'Rauhaniemen uimaranta',
    type: { 'type-code': code },
    location: { city: { 'city-code': 837 }, geometries: point([23.8, 61.5]), ...location },
    ...change,
  };
}
const page = (...items: LipasSite[]): LipasPage => ({
  items,
  pagination: { 'total-items': items.length, 'total-pages': 1 },
});

describe('readSports', () => {
  it('counts both kinds of public swimming places as beaches', () => {
    expect(readSports([page(site(3220), site(3230))]).map(({ type }) => type)).toEqual([
      'beach',
      'beach',
    ]);
  });

  it('leaves out what is not in use', () => {
    const statuses = ['out-of-service-permanently', 'incorrect-data', 'planned'];
    expect(readSports([page(...statuses.map((status) => site(3220, { status })))])).toEqual([]);
  });

  it('fails when a page is missing', () => {
    const { items } = page(site(3220));
    const pages = [{ items, pagination: { 'total-items': 101, 'total-pages': 2 } }];
    expect(() => readSports(pages)).toThrow('Got 1 of 101');
  });

  it('reads what is told of a place, and keeps no link but to a web page', () => {
    const [beach, other] = readSports([
      page(
        site(3220, {
          name: ' Rauhaniemen  uimaranta',
          www: 'https://example.fi/',
          properties: { 'toilet?': true, 'sauna?': false, 'pier?': true },
          location: { address: 'Katu 1', 'postal-office': 'TAMPERE' },
        }),
        site(3220, { www: 'www.example.fi' }),
      ),
    ]);
    expect(beach).toMatchObject({
      name: 'Rauhaniemen uimaranta',
      address: 'Katu 1, Tampere',
      url: 'https://example.fi/',
      facilities: ['toilet'],
      lengthKm: null,
      municipalityCode: '837',
    });
    expect(other).toMatchObject({ address: null, url: null });
  });
});

describe('sports for the map and the score', () => {
  const sports = readSports([
    page(
      site(4402, { name: 'Latu', location: { geometries: track } }),
      site(3220, { name: 'Akaa', location: { city: { 'city-code': 20 } } }),
    ),
  ]);

  it('shows only the study area, with tracks as flat lines', () => {
    const { features } = buildSports(sports, new Set(['837']));
    expect(features.map(({ properties }) => properties.name)).toEqual(['Latu']);
    expect(features[0]?.geometry).toEqual({
      type: 'MultiLineString',
      coordinates: [
        [
          [23.8, 61.5],
          [23.8, 61.501],
        ],
      ],
    });
  });

  it('lets walks lead to places next door, and to anywhere along a track', () => {
    const points = sportPoints(sports);
    expect(points.filter(({ type }) => type === 'beach')).toHaveLength(1);
    // 111 m: both ends, and two points between them.
    expect(points.filter(({ type }) => type === 'skiing')).toHaveLength(4);
  });

  it('spaces points evenly over the corners of a line', () => {
    const line = [0, 0.0003, 0.0006, 0.002].map((north): LonLat => [23.8, 61.5 + north]);
    const points = pointsAlong(line, 50);
    const gaps = points.slice(1).map((at, i) => distanceMetres(points[i] ?? at, at));
    expect(gaps.slice(0, -1).every((gap) => Math.abs(gap - 50) < 0.1)).toBe(true);
    expect(points.at(-1)).toEqual(line.at(-1));
  });
});

it('describes every track at the same spot', () => {
  const onStartHere = vi.fn();
  const common = { address: null, url: null, facilities: [], litKm: null };
  const popup = sportPopup(
    [
      { ...common, id: 1, type: 'jogging', name: 'Suolijärvi', lengthKm: 4.3, litKm: 4 },
      { ...common, id: 2, type: 'skiing', name: null, lengthKm: 3, litKm: 3, address: 'Katu 1' },
    ],
    onStartHere,
  );
  expect([...popup.children].map(({ textContent }) => textContent)).toEqual([
    'Suolijärvi',
    'Jogging track, 4.3 km, lit 4 km',
    'Ski track',
    '3 km, lit',
    'Choose this place',
  ]);
  popup.querySelector('button')?.click();
  expect(onStartHere).toHaveBeenCalledOnce();
});
