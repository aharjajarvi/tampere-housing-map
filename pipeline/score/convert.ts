import { cellArea, cellToLatLng, latLngToCell, UNITS } from 'h3-js';
import { coverage, score } from '../../src/config';
import { areaAt } from '../../src/prices/lookup';
import type { PostalAreaCollection } from '../../src/prices/types';
import type { ScoreCell } from '../../src/score/types';
import type { Raster } from '../tiff';

/** Corine 2024 level 4: blocks of flats, and small houses. */
const RESIDENTIAL = new Set([1111, 1121]);
const METRES_PER_DEGREE = 111_195;

/** Hexagons of the travel-time grid with enough homes, and their postal areas. */
export function buildScoreCells(raster: Raster, areas: PostalAreaCollection): ScoreCell[] {
  const homesM2 = new Map<string, number>();
  for (let row = 0; row < raster.height; row++) {
    const lat = raster.north - (row + 0.5) * raster.stepLat;
    const pixelM2 =
      raster.stepLat * raster.stepLon * METRES_PER_DEGREE ** 2 * Math.cos((lat * Math.PI) / 180);
    for (let column = 0; column < raster.width; column++) {
      if (!RESIDENTIAL.has(raster.valueAt(column, row))) continue;
      const lon = raster.west + (column + 0.5) * raster.stepLon;
      const cell = latLngToCell(lat, lon, coverage.h3Resolution);
      homesM2.set(cell, (homesM2.get(cell) ?? 0) + pixelM2);
    }
  }
  return [...homesM2]
    .map(([cell, m2]) => {
      const [lat, lon] = cellToLatLng(cell);
      return { cell, share: m2 / cellArea(cell, UNITS.m2), position: [lon, lat] as const };
    })
    .filter(({ share }) => share >= score.minResidentialShare)
    .flatMap(({ cell, share, position }) => {
      const area = areaAt(areas, [...position]);
      // Pixels along edges can add up to slightly more than the hexagon.
      const residentialShare = Math.min(1, Math.round(share * 100) / 100);
      return area ? [{ cell, postalCode: area.postalCode, residentialShare }] : [];
    })
    .sort((a, b) => (a.cell < b.cell ? -1 : 1));
}
