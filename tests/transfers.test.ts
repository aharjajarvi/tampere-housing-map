import { cellToLatLng, gridDisk, gridDistance, latLngToCell } from 'h3-js';
import { expect, it } from 'vitest';
import type { TravelTime } from '../src/coverage/compute';
import { transferBoundaries } from '../src/coverage/transfers';

const middle = latLngToCell(61.5, 23.76, 9);

/** Walking next to the middle, then direct lines, then one transfer. */
const times = new Map<string, TravelTime>(
  gridDisk(middle, 6).map((cell) => {
    const rings = gridDistance(middle, cell);
    return [cell, { seconds: rings * 100, transfers: rings < 2 ? null : rings < 4 ? 0 : 1 }];
  }),
);

it('draws each edge between different numbers of transfers once', () => {
  const { lines } = transferBoundaries(times, 3600);
  // A disc of k rings has 6(2k + 1) outer edges, here with k = 3. Walking is no boundary.
  expect(lines.features).toHaveLength(42);
  const [lon = 0, lat = 0] = lines.features[0]?.geometry.coordinates[0] ?? [];
  expect(lon).toBeCloseTo(23.76, 1);
  expect(lat).toBeCloseTo(61.5, 1);
});

it('labels each larger area once, well inside it', () => {
  const { labels } = transferBoundaries(times, 3600);
  expect(labels.features.map(({ properties }) => properties)).toEqual([
    { transfers: 0, cells: 37 },
    { transfers: 1, cells: 90 },
  ]);
  const [lat, lon] = cellToLatLng(middle);
  expect(labels.features[0]?.geometry.coordinates).toEqual([lon, lat]);
});

it('leaves out what is beyond the limit, and does not label small areas', () => {
  const { lines, labels } = transferBoundaries(times, 300);
  expect(lines.features).toHaveLength(0);
  expect(labels.features).toHaveLength(1);
  expect(transferBoundaries(new Map([...times].slice(0, 3)), 3600).labels.features).toEqual([]);
});
