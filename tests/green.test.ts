import type { Position } from 'geojson';
import { latLngToCell } from 'h3-js';
import { describe, expect, it, vi } from 'vitest';
import { buildParks, parkName, type ParkPartCollection } from '../pipeline/green/convert';
import { buildGreenShares } from '../pipeline/score/greenShare';
import { simplifyRing } from '../pipeline/simplify';
import type { Raster } from '../pipeline/tiff';
import { landCover } from '../src/config';
import { greenCoverOverlay } from '../src/green/cover';
import { landCoverOverlay } from '../src/green/landCover';
import { parkPopup } from '../src/green/parks';
import { shareShapes } from '../src/green/share';
import { recolor } from '../src/green/recolor';

vi.mock('maplibre-gl', () => ({ Popup: vi.fn(), addProtocol: vi.fn() }));

const square: Position[] = [
  [23.7, 61.5],
  [23.71, 61.5],
  [23.71, 61.51],
  [23.7, 61.51],
  [23.7, 61.5],
];

function part(id: string, useClass: string, area: number): ParkPartCollection['features'][number] {
  return {
    type: 'Feature',
    properties: {
      viheralueen_nimi_ja_tunnus: id,
      viheralueen_kayttoluokka: useClass,
      pinta_ala_m2: area,
    },
    geometry: { type: 'Polygon', coordinates: [square] },
  };
}

describe('buildParks', () => {
  it('joins the parts of a park, sums their area and takes the largest class', () => {
    const features = [
      part('837NÄSINPUISTO 2187-006', 'A', 100.4),
      part('837NÄSINPUISTO 2187-006 ', 'B', 300.4),
      part('837LUUKONPUISTO', 'A', 5),
    ];
    const parks = buildParks({ type: 'FeatureCollection', features, numberMatched: 3 }).features;
    expect(parks.map((park) => park.properties)).toEqual([
      { parkId: '837NÄSINPUISTO 2187-006', name: 'Näsinpuisto', useClass: 'B', areaM2: 401 },
      { parkId: '837LUUKONPUISTO', name: 'Luukonpuisto', useClass: 'A', areaM2: 5 },
    ]);
    expect(parks[0]?.geometry.coordinates).toEqual([[square], [square]]);
  });

  it('fails when the server sent only some of the parts', () => {
    const features = [part('837X', 'A', 1)];
    expect(() => buildParks({ type: 'FeatureCollection', features, numberMatched: 2 })).toThrow(
      '1 of 2',
    );
  });
});

it('cleans park names', () => {
  expect(parkName('837PYYNIKIN KIRKKOPUISTO 2186-004')).toBe('Pyynikin Kirkkopuisto');
  expect(parkName('837KIISKISAARENPUISTO 22_24486-001')).toBe('Kiiskisaarenpuisto');
  expect(parkName('837PÖKHÖLMINPUISTO 22 24480 004')).toBe('Pökhölminpuisto');
  expect(parkName('837VUOREKSEN PUMPTRACK 1490_003_45')).toBe('Vuoreksen Pumptrack');
  expect(parkName('837KUMPULANPUISTO 4 2180-001')).toBe('Kumpulanpuisto 4');
  expect(parkName('83720_24490-002')).toBeNull();
  expect(parkName('837NIMI LAUSUNNOLLA 3 1890-010')).toBeNull();
});

describe('simplifyRing', () => {
  it('drops points close to the outline and keeps corners', () => {
    const [a, b, ...rest] = square as [Position, Position, ...Position[]];
    // About 0.6 m and 11 m off the bottom edge.
    expect(simplifyRing([a, [23.705, 61.500005], b, ...rest], 1.5)).toEqual(square);
    expect(simplifyRing([a, [23.705, 61.5001], b, ...rest], 1.5)).toHaveLength(6);
  });

  it('leaves a ring alone if it would collapse', () => {
    const tiny: Position[] = [
      [23.7, 61.5],
      [23.700001, 61.5],
      [23.700001, 61.500001],
      [23.7, 61.5],
    ];
    expect(simplifyRing(tiny, 1.5)).toEqual(tiny);
  });
});

it('describes a park, falling back to the source class', () => {
  const park = { parkId: 'x', name: null, useClass: 'SUOJELUALUEET', areaM2: 32_400 };
  expect(parkPopup(park).textContent).toBe('Unnamed green areaProtected area, 3.2 ha');
  expect(
    parkPopup({ ...park, name: 'Näsinpuisto', useClass: 'UUSI', areaM2: 950 }).textContent,
  ).toBe('NäsinpuistoUUSI, 950 m²');
});

it('leaves the tile placeholder unencoded, and never asks for slow tiles', () => {
  const source = greenCoverOverlay().sources['green-cover'];
  if (source?.type !== 'raster') throw new Error('not a raster source');
  expect(source.tiles?.[0]).toContain('&bbox={bbox-epsg-3857}');
  expect(source.minzoom).toBe(13);
});

it('recolours known pixels and hides the rest', () => {
  // Coniferous forest, housing, forest that is already transparent.
  const pixels = new Uint8ClampedArray([0, 0xa5, 0, 255, 0xfe, 0, 0, 255, 0, 0xa5, 0, 0]);
  recolor(pixels, [{ color: '#2f8f3e', sourceColors: ['#00a500'] }]);
  expect([...pixels.slice(0, 4)]).toEqual([0x2f, 0x8f, 0x3e, 255]);
  expect(pixels[7]).toBe(0);
  expect(pixels[11]).toBe(0);
});

it('gives every land cover colour to one category only', () => {
  const colors = landCover.categories.flatMap((category) => [...category.sourceColors]);
  expect(new Set(colors).size).toBe(colors.length);
  const source = landCoverOverlay().sources['land-cover'];
  if (source?.type !== 'raster') throw new Error('not a raster source');
  expect(source.tiles?.[0]).toMatch(/^landcover:\/\/paikkatiedot.*&bbox=\{bbox-epsg-3857\}$/);
});

describe('green share', () => {
  const position: [number, number] = [23.8505, 61.4505];
  const cell = latLngToCell(position[1], position[0], 9);
  /** Pixels of about 20 m over an area of about 1 km. */
  const raster = (valueAt: (column: number, row: number) => number): Raster => ({
    width: 50,
    height: 50,
    west: position[0] - 0.0095,
    north: position[1] + 0.0045,
    stepLon: 0.00038,
    stepLat: 0.00018,
    valueAt,
  });
  const FOREST = 3121;
  const HOMES = 1121;
  const LAKE = 5121;

  it('is the part of the land, without water', () => {
    // Columns take turns, so every hexagon has half of each.
    const half = buildGreenShares(
      raster((column) => (column % 2 ? FOREST : HOMES)),
      () => true,
    );
    expect(Math.abs((half[cell] ?? 0) - 50)).toBeLessThanOrEqual(3);
    const shore = buildGreenShares(
      raster((column) => (column % 2 ? FOREST : LAKE)),
      () => true,
    );
    expect(shore[cell]).toBe(100);
  });

  it('leaves out water, missing data and what is not wanted', () => {
    expect(
      buildGreenShares(
        raster(() => LAKE),
        () => true,
      ),
    ).toEqual({});
    expect(
      buildGreenShares(
        raster(() => 65535),
        () => true,
      ),
    ).toEqual({});
    expect(
      buildGreenShares(
        raster(() => FOREST),
        () => false,
      ),
    ).toEqual({});
  });

  it('is drawn as one hexagon per share', () => {
    const { features } = shareShapes({ [cell]: 42 });
    expect(features).toHaveLength(1);
    expect(features[0]?.properties).toEqual({ share: 42 });
    expect(features[0]?.geometry.coordinates[0]).toHaveLength(7);
  });
});
