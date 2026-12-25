import type { Position } from 'geojson';

const METRES_PER_DEGREE = 111_195;

/**
 * Drops points of a closed ring that lie within `toleranceM` of the simplified
 * outline (Douglas-Peucker). A ring that would collapse is returned unchanged.
 */
export function simplifyRing(ring: Position[], toleranceM: number): Position[] {
  const lonScale = Math.cos(((ring[0]?.[1] ?? 0) * Math.PI) / 180);
  const points = ring.map(([lon = 0, lat = 0]): [number, number] => [
    lon * lonScale * METRES_PER_DEGREE,
    lat * METRES_PER_DEGREE,
  ]);
  const keep = new Set([0, ring.length - 1]);
  const spans: [number, number][] = [[0, ring.length - 1]];
  for (let span = spans.pop(); span; span = spans.pop()) {
    const [start, end] = span;
    let farthest = -1;
    let distance = toleranceM;
    for (let index = start + 1; index < end; index++) {
      const candidate = distanceToSegment(points, index, start, end);
      if (candidate > distance) {
        farthest = index;
        distance = candidate;
      }
    }
    if (farthest < 0) continue;
    keep.add(farthest);
    spans.push([start, farthest], [farthest, end]);
  }
  const simplified = ring.filter((_, index) => keep.has(index));
  // A closed ring needs three corners and the repeated first point.
  return simplified.length >= 4 ? simplified : ring;
}

function distanceToSegment(
  points: readonly [number, number][],
  index: number,
  start: number,
  end: number,
): number {
  const [x, y] = points[index] ?? [0, 0];
  const [x1, y1] = points[start] ?? [0, 0];
  const [x2, y2] = points[end] ?? [0, 0];
  const lengthSquared = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  const along =
    lengthSquared === 0 ? 0 : ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / lengthSquared;
  const t = Math.max(0, Math.min(1, along));
  return Math.hypot(x - (x1 + t * (x2 - x1)), y - (y1 + t * (y2 - y1)));
}
