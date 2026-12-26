import { cellToLatLng, latLngToCell } from 'h3-js';
import { coverage } from '../../src/config';
import type { GreenShares } from '../../src/green/types';
import type { Raster } from '../tiff';
import { GREEN } from './convert';

/** Corine 2024 classes for rivers and lakes, and what lies outside the data. */
const isWater = (value: number) => value >= 5000 && value < 6000;
const NO_DATA = 65535;
/** Hexagons with less land, or less data, than this part of their pixels have no share. */
const MIN_KNOWN = 0.5;
const MIN_LAND = 0.1;
/** Pixels between looks at which hexagon a row is in. A row crosses one in about 22. */
const STRIDE = 4;

/** Whole per cent of each hexagon's land that is green, for hexagons `isWanted` accepts. */
export function buildGreenShares(
  raster: Raster,
  isWanted: (position: [lon: number, lat: number]) => boolean,
): GreenShares {
  const counts = new Map<string, { all: number; known: number; land: number; green: number }>();
  const { width, height, west, north, stepLon, stepLat } = raster;

  for (let row = 0; row < height; row++) {
    const lat = north - (row + 0.5) * stepLat;
    const cellOf = (column: number) =>
      latLngToCell(lat, west + (column + 0.5) * stepLon, coverage.h3Resolution);
    const count = (cell: string, column: number) => {
      let entry = counts.get(cell);
      if (!entry) counts.set(cell, (entry = { all: 0, known: 0, land: 0, green: 0 }));
      const value = raster.valueAt(column, row);
      entry.all++;
      if (value === NO_DATA) return;
      entry.known++;
      if (isWater(value)) return;
      entry.land++;
      if (GREEN.has(value)) entry.green++;
    };
    let start = 0;
    let cell = cellOf(0);
    count(cell, 0);
    while (start < width - 1) {
      const end = Math.min(start + STRIDE, width - 1);
      const next = cellOf(end);
      // Hexagons are convex: between two pixels of one, a row does not leave it.
      for (let column = start + 1; column < end; column++)
        count(next === cell ? cell : cellOf(column), column);
      count(next, end);
      start = end;
      cell = next;
    }
  }

  const shares: Record<string, number> = {};
  for (const [cell, { all, known, land, green }] of counts) {
    if (known < all * MIN_KNOWN || land < known * MIN_LAND) continue;
    const [lat, lon] = cellToLatLng(cell);
    if (isWanted([lon, lat])) shares[cell] = Math.round((100 * green) / land);
  }
  return shares;
}
