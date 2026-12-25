import { distanceMetres, type LonLat } from '../../src/geo';
import type { Raster } from '../tiff';

/** Straight-line metres from a position to the nearest of something; null when there is none. */
export type Nearest = (position: LonLat) => number | null;

/**
 * Finds the nearest connected patch of the given land-cover classes that is at least
 * `minM2` large. Pixels connect along their sides. Patches are cut at the raster's edge.
 */
export function nearestPatch(raster: Raster, codes: ReadonlySet<number>, minM2: number): Nearest {
  const { width, height, west, north, stepLon, stepLat } = raster;
  const isIncluded = largePatches(raster, codes, minM2);
  const centre = (column: number, row: number): LonLat => [
    west + (column + 0.5) * stepLon,
    north - (row + 0.5) * stepLat,
  ];
  const [first, right, below] = [centre(0, 0), centre(1, 0), centre(0, 1)];
  // Widths shrink northwards, so the first row has the narrowest pixels.
  const pixelM = Math.min(distanceMetres(first, right), distanceMetres(first, below));

  return (position) => {
    const column = Math.floor((position[0] - west) / stepLon);
    const row = Math.floor((north - position[1]) / stepLat);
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
