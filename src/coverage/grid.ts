import { getHexagonEdgeLengthAvg, gridDisk, latLngToCell, UNITS } from 'h3-js';
import { coverage } from '../config';
import type { LonLat } from '../geo';

export function cellAt([lon, lat]: LonLat): string {
  return latLngToCell(lat, lon, coverage.h3Resolution);
}

/** Cells that are sure to include every one whose centre is this close, and some others. */
export function cellsWithin(position: LonLat, metres: number): string[] {
  return gridDisk(cellAt(position), ringsWithin(metres));
}

/** Rings of cells around the one a position is in. */
export function ringsWithin(metres: number): number {
  const edge = getHexagonEdgeLengthAvg(coverage.h3Resolution, UNITS.m);
  // The position can be up to an edge from its cell's centre. Each ring adds at least
  // 1.5 edges; the margin covers cells that are smaller than average.
  return Math.ceil(((metres + edge) / (1.5 * edge)) * 1.15);
}
