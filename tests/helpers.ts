import { vi } from 'vitest';
import type { OverlayMap } from '../src/layers/registry';
import type { Ad, Listing } from '../src/listings/types';
import type { Overlay } from '../src/layers/types';
import { scoredServices, type ScoreCell, type ScoredService } from '../src/score/types';

export function fakeMap() {
  const map = {
    addSource: vi.fn(),
    addLayer: vi.fn(),
    getLayer: vi.fn(),
    setLayoutProperty: vi.fn(),
    setPaintProperty: vi.fn(),
    on: vi.fn(),
    queryRenderedFeatures: vi.fn((): unknown[] => []),
    getCanvas: vi.fn(() => document.createElement('canvas')),
  };
  return { ...map, asMap: map as unknown as OverlayMap };
}

/** Every scored service 400 m away, without a name unless given. */
export function servicesAt400(
  names: Partial<Record<ScoredService, string>> = {},
): ScoreCell['services'] {
  return Object.fromEntries(
    scoredServices.map((type) => [type, { metres: 400, name: names[type] ?? null }]),
  ) as ScoreCell['services'];
}

export function testOverlay(change: Partial<Overlay> = {}): Overlay {
  return {
    id: 'parks',
    label: 'Parks',
    attribution: '© Test',
    sources: {
      parks: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    },
    layers: [
      { id: 'parks-fill', type: 'fill', source: 'parks', paint: { 'fill-opacity': 0.5 } },
      { id: 'parks-line', type: 'line', source: 'parks' },
    ],
    ...change,
  };
}

export const ad = (change: Partial<Ad> = {}): Ad => ({
  kind: 'rent',
  address: 'Kokeilutie 2, Mallila, Tampere',
  priceEur: 800,
  areaM2: 50,
  rooms: 2,
  layout: '2h + k',
  floor: null,
  housingType: 'flat',
  buildYear: 1990,
  available: 'now',
  url: null,
  ...change,
});
export const listing = (id: string, change: Partial<Listing> = {}): Listing => ({
  ...ad(),
  id,
  source: 'test',
  position: [23.8, 61.5],
  accuracy: 'building',
  firstSeen: '2026-12-25',
  lastSeen: '2026-12-25',
  rating: null,
  note: '',
  ...change,
});
