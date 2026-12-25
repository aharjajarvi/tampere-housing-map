import { describe, expect, it } from 'vitest';
import type { TransitData } from '../src/transit/data';
import type { TransitMode } from '../src/transit/types';
import { applyView, initialView, parseLineNumbers, type TransitView } from '../src/transit/view';

function line(routeId: string, mode: TransitMode): TransitData['lines']['features'][number] {
  return {
    type: 'Feature',
    properties: { routeId, shortName: routeId, longName: '', mode, color: null },
    geometry: { type: 'LineString', coordinates: [] },
  };
}

function stop(stopId: string, lines: string[]): TransitData['stops']['features'][number] {
  return {
    type: 'Feature',
    properties: { stopId, code: stopId, name: '', zone: 'A', modes: [], lines },
    geometry: { type: 'Point', coordinates: [0, 0] },
  };
}

const data: Pick<TransitData, 'lines' | 'stops'> = {
  lines: {
    type: 'FeatureCollection',
    features: [line('3', 'tram'), line('3', 'tram'), line('8A', 'bus')],
  },
  stops: {
    type: 'FeatureCollection',
    features: [stop('both', ['3', '8A']), stop('bus', ['8A']), stop('unused', [])],
  },
};

function show(change: Partial<TransitView>) {
  const { lines, stops } = applyView(data, { ...initialView, ...change });
  return {
    lines: lines.features.map((f) => `${f.properties.routeId} ${f.properties.emphasis}`),
    stops: stops.features.map((f) => `${f.properties.stopId} ${f.properties.emphasis}`),
  };
}

describe('applyView', () => {
  it('shows everything at first, including unused stops', () => {
    expect(show({})).toEqual({
      lines: ['3 normal', '3 normal', '8A normal'],
      stops: ['both normal', 'bus normal', 'unused normal'],
    });
  });

  it('filters by mode and by line number, with the stops they serve', () => {
    expect(show({ hiddenModes: new Set(['bus']) })).toEqual({
      lines: ['3 normal', '3 normal'],
      stops: ['both normal'],
    });
    expect(show({ lineNumbers: parseLineNumbers('8a') })).toEqual({
      lines: ['8A normal'],
      stops: ['both normal', 'bus normal'],
    });
  });

  it('marks the selected line with its stops and dims the rest', () => {
    expect(show({ selectedLine: '3' })).toEqual({
      lines: ['3 selected', '3 selected', '8A dimmed'],
      stops: ['both selected', 'bus dimmed', 'unused dimmed'],
    });
  });
});

it('parses line numbers with any separators', () => {
  expect([...parseLineNumbers(' 1, 3;8A  3,')]).toEqual(['1', '3', '8a']);
  expect(parseLineNumbers('  ').size).toBe(0);
});
