import { cellsToDirectedEdge, cellToLatLng, directedEdgeToBoundary, gridDisk } from 'h3-js';
import type { FeatureCollection, LineString, Point } from 'geojson';
import { coverage } from '../config';
import type { TravelTimes } from './compute';

export interface TransferBoundaries {
  /** Cell edges between areas that need a different number of transfers. */
  readonly lines: FeatureCollection<LineString>;
  /** One point well inside each larger area, with its number of transfers. */
  readonly labels: FeatureCollection<Point, { transfers: number; cells: number }>;
}

export const noBoundaries: TransferBoundaries = {
  lines: { type: 'FeatureCollection', features: [] },
  labels: { type: 'FeatureCollection', features: [] },
};

/** Areas within the limit by number of transfers. Walking all the way counts as none. */
export function transferBoundaries(times: TravelTimes, maxSec: number): TransferBoundaries {
  const levels = new Map<string, number>();
  for (const [cell, { seconds, transfers }] of times) {
    if (seconds <= maxSec) levels.set(cell, transfers ?? 0);
  }

  const lines: TransferBoundaries['lines']['features'] = [];
  /** Cells at the edge of their area, where the search for its middle starts. */
  const rim: string[] = [];
  for (const [cell, level] of levels) {
    let isRim = false;
    for (const near of neighbours(cell)) {
      const other = levels.get(near);
      if (other === level) continue;
      isRim = true;
      // Each pair is met from both sides.
      if (other === undefined || cell > near) continue;
      const edge = directedEdgeToBoundary(cellsToDirectedEdge(cell, near));
      lines.push({
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates: edge.map(([lat, lon]) => [lon, lat]) },
      });
    }
    if (isRim) rim.push(cell);
  }

  const depths = depthsFrom(rim, levels);
  const labels: TransferBoundaries['labels']['features'] = [];
  for (const area of areas(levels)) {
    if (area.length < coverage.minLabelledCells) continue;
    const middle = area.reduce((a, b) => ((depths.get(b) ?? 0) > (depths.get(a) ?? 0) ? b : a));
    const [lat, lon] = cellToLatLng(middle);
    labels.push({
      type: 'Feature',
      properties: { transfers: levels.get(middle) ?? 0, cells: area.length },
      geometry: { type: 'Point', coordinates: [lon, lat] },
    });
  }
  return {
    lines: { type: 'FeatureCollection', features: lines },
    labels: { type: 'FeatureCollection', features: labels },
  };
}

/** Steps from the edge of the cell's own area. */
function depthsFrom(rim: readonly string[], levels: ReadonlyMap<string, number>) {
  const depths = new Map(rim.map((cell) => [cell, 0]));
  // Cells added to a map while it is being gone through are visited too.
  for (const [cell, depth] of depths) {
    for (const near of neighbours(cell)) {
      if (levels.has(near) && !depths.has(near)) depths.set(near, depth + 1);
    }
  }
  return depths;
}

/** Connected cells with the same number of transfers. */
function areas(levels: ReadonlyMap<string, number>): string[][] {
  const seen = new Set<string>();
  const found: string[][] = [];
  for (const [start, level] of levels) {
    if (seen.has(start)) continue;
    seen.add(start);
    const area = [start];
    for (const cell of area) {
      for (const near of neighbours(cell)) {
        if (seen.has(near) || levels.get(near) !== level) continue;
        seen.add(near);
        area.push(near);
      }
    }
    found.push(area);
  }
  return found;
}

/** Kept, because moving the slider goes through the same cells again. */
const neighboursOf = new Map<string, readonly string[]>();

function neighbours(cell: string): readonly string[] {
  let near = neighboursOf.get(cell);
  if (!near) {
    near = gridDisk(cell, 1).filter((other) => other !== cell);
    neighboursOf.set(cell, near);
  }
  return near;
}
