import {
  cellToBoundary,
  cellToLatLng,
  getHexagonEdgeLengthAvg,
  gridDisk,
  latLngToCell,
  UNITS,
} from 'h3-js';
import type { FeatureCollection, Polygon } from 'geojson';
import { coverage, walking } from '../config';
import type { LonLat } from '../geo';
import type { ReachedStop } from '../routing/types';

export interface TravelTime {
  readonly seconds: number;
  /** Null when walking all the way is fastest. */
  readonly transfers: number | null;
}

/** Travel time by H3 cell. Cells beyond the maximum are left out. */
export type TravelTimes = ReadonlyMap<string, TravelTime>;

const METRES_PER_DEGREE = 111_195;

/**
 * Travel time to every cell centre: the fastest of walking straight from the
 * origin, and walking on from any reached stop (spec section 6.3). For arrivals
 * the same sums apply in reverse.
 */
export function computeTravelTimes(origin: LonLat, stops: readonly ReachedStop[]): TravelTimes {
  const times = new Map<string, TravelTime>();
  const centres = new Map<string, LonLat>();

  function walkFrom(
    start: LonLat,
    startSec: number,
    transfers: number | null,
    maxWalkSec: number,
  ): void {
    const limitSec = Math.min(maxWalkSec, coverage.maxTravelTimeSec - startSec);
    if (limitSec < 0) return;
    const cell = latLngToCell(start[1], start[0], coverage.h3Resolution);
    for (const near of gridDisk(cell, ringsWithin(limitSec))) {
      let centre = centres.get(near);
      if (!centre) {
        const [lat, lon] = cellToLatLng(near);
        centre = [lon, lat];
        centres.set(near, centre);
      }
      const walkSec =
        (distanceMetres(start, centre) * walking.detourFactor) / walking.speedMetresPerSec;
      if (walkSec > limitSec) continue;
      const seconds = startSec + walkSec;
      if (seconds < (times.get(near)?.seconds ?? Infinity)) times.set(near, { seconds, transfers });
    }
  }

  walkFrom(origin, 0, null, coverage.maxTravelTimeSec);
  for (const stop of stops)
    walkFrom(stop.position, stop.durationSec, stop.transfers, walking.maxEgressSec);
  return times;
}

/** Travel time of the cell a position is in, or null if it has none. */
export function lookUp(times: TravelTimes, [lon, lat]: LonLat): TravelTime | null {
  return times.get(latLngToCell(lat, lon, coverage.h3Resolution)) ?? null;
}

/** One hexagon per cell, with its travel time in seconds. */
export function toGeoJson(times: TravelTimes): FeatureCollection<Polygon, { seconds: number }> {
  return {
    type: 'FeatureCollection',
    features: [...times].map(([cell, { seconds }]) => ({
      type: 'Feature',
      properties: { seconds: Math.ceil(seconds) },
      geometry: { type: 'Polygon', coordinates: [cellToBoundary(cell, true)] },
    })),
  };
}

/** Rings of cells that are sure to hold every centre within a walk. */
function ringsWithin(walkSec: number): number {
  const edge = getHexagonEdgeLengthAvg(coverage.h3Resolution, UNITS.m);
  const metres = (walkSec * walking.speedMetresPerSec) / walking.detourFactor;
  // The start can be up to an edge from its cell's centre. Each ring adds at least
  // 1.5 edges; the margin covers cells that are smaller than average.
  return Math.ceil(((metres + edge) / (1.5 * edge)) * 1.15);
}

/** Flat-earth distance, accurate to well under 1 % over walking distances. */
function distanceMetres([lonA, latA]: LonLat, [lonB, latB]: LonLat): number {
  const x = (lonB - lonA) * Math.cos((latA * Math.PI) / 180);
  return Math.hypot(x, latB - latA) * METRES_PER_DEGREE;
}
