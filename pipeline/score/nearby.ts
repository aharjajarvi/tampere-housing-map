import { distanceMetres, type LonLat } from '../../src/geo';
import type { Raster } from '../tiff';

/** Straight-line metres from a position to the nearest of something; null when there is none. */
export type Nearest = (position: LonLat) => number | null;

export interface Patches {
  readonly nearest: Nearest;
  /**
   * Points along the edges of patches, at most so many metres away in a straight line. They are
   * close together near the position and sparser further away.
   */
  edgesWithin(position: LonLat, metres: number): LonLat[];
}

/** Of points in the same direction and about as far away, only the nearest is kept. */
const DIRECTIONS = 36;
const RING_GROWTH = 1.2;

/**
 * Finds connected patches of the given land-cover classes that are at least `minM2` large.
 * Pixels connect along their sides. Patches are cut at the raster's edge.
 */
export function findPatches(raster: Raster, codes: ReadonlySet<number>, minM2: number): Patches {
  const { width, height, west, north, stepLon, stepLat } = raster;
  const isIncluded = largePatches(raster, codes, minM2);
  const centre = (column: number, row: number): LonLat => [
    west + (column + 0.5) * stepLon,
    north - (row + 0.5) * stepLat,
  ];
  const [first, right, below] = [centre(0, 0), centre(1, 0), centre(0, 1)];
  // Widths shrink northwards, so the first row has the narrowest pixels.
  const pixelM = Math.min(distanceMetres(first, right), distanceMetres(first, below));

  const pixelAt = ([lon, lat]: LonLat) => ({
    column: Math.floor((lon - west) / stepLon),
    row: Math.floor((north - lat) / stepLat),
  });

  const nearest: Nearest = (position) => {
    const { column, row } = pixelAt(position);
    let best = Infinity;
    const look = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= width || y >= height || !isIncluded[y * width + x]) return;
      best = Math.min(best, distanceMetres(position, centre(x, y)));
    };
    if (isIncluded[row * width + column]) return 0;
    // Square rings outwards, until not even the closest pixel of a ring could be nearer.
    for (let ring = 1; ring < Math.max(width, height); ring++) {
      if ((ring - 0.5) * pixelM > best) break;
      for (let x = column - ring; x <= column + ring; x++) {
        look(x, row - ring);
        look(x, row + ring);
      }
      for (let y = row - ring + 1; y < row + ring; y++) {
        look(column - ring, y);
        look(column + ring, y);
      }
    }
    return best === Infinity ? null : best;
  };

  const isEdge = (x: number, y: number) => {
    const pixel = y * width + x;
    if (!isIncluded[pixel]) return false;
    return (
      (x > 0 && !isIncluded[pixel - 1]) ||
      (x < width - 1 && !isIncluded[pixel + 1]) ||
      (y > 0 && !isIncluded[pixel - width]) ||
      (y < height - 1 && !isIncluded[pixel + width])
    );
  };

  const edgesWithin = (position: LonLat, metres: number): LonLat[] => {
    const { column, row } = pixelAt(position);
    const reach = Math.ceil(metres / pixelM) + 1;
    const kept = new Map<number, { readonly at: LonLat; readonly distance: number }>();
    for (let y = Math.max(0, row - reach); y <= Math.min(height - 1, row + reach); y++)
      for (let x = Math.max(0, column - reach); x <= Math.min(width - 1, column + reach); x++) {
        if (!isEdge(x, y)) continue;
        const at = centre(x, y);
        const distance = distanceMetres(position, at);
        if (distance > metres) continue;
        const turn = Math.atan2(y - row, x - column) / (2 * Math.PI) + 0.5;
        const ring = Math.floor(Math.log(Math.max(1, distance)) / Math.log(RING_GROWTH));
        const sector = ring * DIRECTIONS + (Math.floor(turn * DIRECTIONS) % DIRECTIONS);
        if (distance < (kept.get(sector)?.distance ?? Infinity)) kept.set(sector, { at, distance });
      }
    return [...kept.values()].map(({ at }) => at);
  };

  return { nearest, edgesWithin };
}

/** One byte per pixel: 1 where the pixel belongs to a large enough patch. */
function largePatches(raster: Raster, codes: ReadonlySet<number>, minM2: number): Uint8Array {
  const { width, height } = raster;
  const UNSEEN = 2;
  const marks = new Uint8Array(width * height);
  for (let row = 0; row < height; row++)
    for (let column = 0; column < width; column++)
      if (codes.has(raster.valueAt(column, row))) marks[row * width + column] = UNSEEN;

  for (let start = 0; start < marks.length; start++) {
    if (marks[start] !== UNSEEN) continue;
    const patch = [start];
    marks[start] = 1;
    // The list grows while it is walked through.
    for (const pixel of patch) {
      const column = pixel % width;
      const neighbours = [
        column > 0 ? pixel - 1 : -1,
        column < width - 1 ? pixel + 1 : -1,
        pixel - width,
        pixel + width,
      ];
      for (const next of neighbours) {
        if (marks[next] !== UNSEEN) continue;
        marks[next] = 1;
        patch.push(next);
      }
    }
    const row = Math.floor(start / width);
    const lat = raster.north - (row + 0.5) * raster.stepLat;
    const pixelM2 =
      distanceMetres([0, lat], [raster.stepLon, lat]) *
      distanceMetres([0, lat], [0, lat + raster.stepLat]);
    if (patch.length * pixelM2 < minM2) for (const pixel of patch) marks[pixel] = 0;
  }
  return marks;
}
