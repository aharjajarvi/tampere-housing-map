import { vi } from 'vitest';
import type { OverlayMap } from '../src/layers/registry';
import type { Overlay } from '../src/layers/types';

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
