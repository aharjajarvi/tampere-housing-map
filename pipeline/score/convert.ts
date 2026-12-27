import { cellArea, cellToLatLng, latLngToCell, UNITS } from 'h3-js';
import { coverage, score, walking } from '../../src/config';
import { distanceMetres, type LonLat } from '../../src/geo';
import { areaAt } from '../../src/prices/lookup';
import type { PostalAreaCollection } from '../../src/prices/types';
import type { Nature } from '../../src/score/settings';
import {
  scoredServices,
  type NearestService,
  type ScoreCell,
  type ScoredService,
} from '../../src/score/types';
import type { Raster } from '../tiff';
import { findPatches, type Patches } from './nearby';
import type { ServiceType } from '../../src/services/types';
import type { SportType } from '../../src/sports/types';

/** Corine 2024 level 4: blocks of flats, and small houses. */
const RESIDENTIAL = new Set([1111, 1121]);
/** Broad-leaved, coniferous and mixed. */
const FOREST = [3111, 3112, 3121, 3122, 3123, 3131, 3132, 3133];
/**
 * Parks; forest; sparse woodland; meadow, heath, rock and open bog. Without clear-cuts
 * (3241), power lines (3246), reed beds (411x) and peat works (4122), and without farmland,
 * golf courses and holiday homes.
 */
export const GREEN: ReadonlySet<number> = new Set([
  1411,
  ...FOREST,
  3242,
  3243,
  3244,
  3211,
  3221,
  3321,
  3331,
  4121,
]);
const LAKE = new Set([5121]);
const METRES_PER_DEGREE = 111_195;

/** Something to walk to. */
export interface Target {
  readonly type: ServiceType | SportType;
  readonly name: string | null;
  readonly position: LonLat;
}

/** Green areas, forests and lakes that are large enough to count. */
export function findNature(raster: Raster): Record<Nature, Patches> {
  return {
    green: findPatches(raster, GREEN, score.minGreenM2),
    // Roads split forests. Bridging even 20 m gaps would chain nearly all trees into one.
    forest: findPatches(raster, new Set(FOREST), score.minForestM2),
    lake: findPatches(raster, LAKE, score.minLakeM2),
  };
}

export function servicesByType(
  services: readonly Target[],
): Record<ScoredService, readonly Target[]> {
  return Object.fromEntries(
    scoredServices.map((type) => {
      const places = services.filter((service) => service.type === type);
      if (places.length === 0) throw new Error(`No places of type "${type}" found`);
      return [type, places];
    }),
  ) as unknown as Record<ScoredService, readonly Target[]>;
}

/** Hexagons of the travel-time grid with enough homes, and what is near them. */
export function buildScoreCells(
  raster: Raster,
  areas: PostalAreaCollection,
  services: readonly Target[],
): ScoreCell[] {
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
  const byType = servicesByType(services);
  const { green, forest, lake } = findNature(raster);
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
      if (!area) return [];
      return [
        {
          cell,
          postalCode: area.postalCode,
          residentialShare,
          greenM: walk(green.nearest([...position])),
          forestM: walk(forest.nearest([...position])),
          lakeM: walk(lake.nearest([...position])),
          services: Object.fromEntries(
            scoredServices.map((type) => [type, nearest(byType[type], [...position])]),
          ) as ScoreCell['services'],
        },
      ];
    })
    .sort((a, b) => (a.cell < b.cell ? -1 : 1));
}

function nearest(places: readonly Target[], position: LonLat): NearestService {
  let name: string | null = null;
  let metres = Infinity;
  for (const place of places) {
    // Tracks have thousands of points.
    if (Math.abs(place.position[1] - position[1]) * METRES_PER_DEGREE > metres) continue;
    const distance = distanceMetres(position, place.position);
    if (distance < metres) [name, metres] = [place.name, distance];
  }
  return { metres: walk(metres), name };
}

/** To ten metres; hexagons are too large for more. */
function walk(metres: number): number;
function walk(metres: number | null): number | null;
function walk(metres: number | null): number | null {
  return metres === null ? null : Math.round((metres * walking.detourFactor) / 10) * 10;
}
