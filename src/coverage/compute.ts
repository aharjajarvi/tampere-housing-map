import { cellToBoundary, cellToLatLng, gridDisk } from 'h3-js';
import type { FeatureCollection, Polygon } from 'geojson';
import { coverage, walking } from '../config';
import { distanceMetres, type LonLat } from '../geo';
import type { ReachedStop } from '../routing/types';
import { cellAt, ringsWithin } from './grid';
import type { CellWalks } from './walks';

export interface TravelTime {
  readonly seconds: number;
  /** Null when walking all the way is fastest. */
  readonly transfers: number | null;
}

/** Travel time by H3 cell. Cells beyond the maximum are left out. */
export type TravelTimes = ReadonlyMap<string, TravelTime>;

/** Walks along streets. Where one is null, it is estimated from straight lines. */
export interface KnownWalks {
  readonly fromOrigin: CellWalks | null;
  fromStop(position: LonLat): CellWalks | null;
}

/**
 * Travel time to every cell centre: the fastest of walking all the way from the
 * origin, and walking on from any reached stop (spec section 6.3). For arrivals
 * the same sums apply in reverse.
 */
export function computeTravelTimes(
  origin: LonLat,
  stops: readonly ReachedStop[],
  maxTravelTimeSec: number = coverage.maxTravelTimeSec,
  walks: KnownWalks | null = null,
): TravelTimes {
  const times = new Map<string, TravelTime>();

  function reach(cell: string, seconds: number, transfers: number | null): void {
    if (seconds < (times.get(cell)?.seconds ?? Infinity)) times.set(cell, { seconds, transfers });
  }

  function follow(known: CellWalks, startSec: number, transfers: number | null): void {
    for (const [cell, walkSec] of known)
      if (startSec + walkSec <= maxTravelTimeSec) reach(cell, startSec + walkSec, transfers);
  }

  function estimate(
    start: LonLat,
    startSec: number,
    transfers: number | null,
    maxWalkSec: number,
  ): void {
    const limitSec = Math.min(maxWalkSec, maxTravelTimeSec - startSec);
    if (limitSec < 0) return;
    const metres = (limitSec * walking.speedMetresPerSec) / walking.detourFactor;
    for (const [near, centre] of cellsAround(cellAt(start), ringsWithin(metres))) {
      const walkSec =
        (distanceMetres(start, centre) * walking.detourFactor) / walking.speedMetresPerSec;
      if (walkSec > limitSec) continue;
      reach(near, startSec + walkSec, transfers);
    }
  }

  if (walks?.fromOrigin) follow(walks.fromOrigin, 0, null);
  else estimate(origin, 0, null, maxTravelTimeSec);
  for (const { position, durationSec, transfers } of stops) {
    const known = walks?.fromStop(position);
    if (known) follow(known, durationSec, transfers);
    else estimate(position, durationSec, transfers, walking.maxEgressSec);
  }
  return times;
}

type CellCentre = readonly [cell: string, centre: LonLat];

/** Kept, because the area score computes many arrivals from the same stops. */
const centres = new Map<string, CellCentre>();
const disks = new Map<string, readonly CellCentre[]>();

/** Cells with their centres. Most requests start from the same few thousand stops. */
function cellsAround(cell: string, rings: number): readonly CellCentre[] {
  const key = `${cell} ${rings}`;
  let disk = disks.get(key);
  if (!disk) {
    disk = gridDisk(cell, rings).map((near) => {
      let entry = centres.get(near);
      if (!entry) {
        const [lat, lon] = cellToLatLng(near);
        entry = [near, [lon, lat]];
        centres.set(near, entry);
      }
      return entry;
    });
    disks.set(key, disk);
  }
  return disk;
}

/** Travel time of the cell a position is in, or null if it has none. */
export function lookUp(times: TravelTimes, position: LonLat): TravelTime | null {
  return times.get(cellAt(position)) ?? null;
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
