import { vehicles, type Vehicle } from '../routing/types';
import { amenities, nature, type Amenity } from './settings';
import {
  scoredServices,
  type NearestRide,
  type NearestService,
  type Rides,
  type ScoreCell,
  type ScoredService,
} from './types';

/** What ways along streets are worked out to. */
export type NearbyTarget = Amenity;

/** What one can go to by each. Nobody chooses a home by the drive to a forest. */
export const ridesTo: Readonly<Record<Vehicle, readonly NearbyTarget[]>> = {
  bike: amenities,
  car: amenities.filter((amenity) => !nature.some((each) => each === amenity)),
};

/** In the order of `cells`, like the walks. */
interface RideColumns {
  readonly seconds: Readonly<Partial<Record<NearbyTarget, readonly (number | null)[]>>>;
  /** As index in `allNames`. */
  readonly names: Readonly<Partial<Record<NearbyTarget, readonly (number | null)[]>>>;
}

export interface NearbyRides extends Readonly<Record<Vehicle, RideColumns>> {
  readonly allNames: readonly string[];
}

/**
 * Shape of data/processed/score/walks.json, shared with the pipeline: walks along streets from
 * the residential hexagons to the nearest of each thing (spec section 6.7).
 */
export interface NearbyWalks {
  /** Tells whether the file still matches the data it was made from. */
  readonly madeFrom: string;
  readonly cells: readonly string[];
  /**
   * In the order of `cells`. Null where the estimate has to do. What the score has learnt to
   * count since the file was made is missing.
   */
  readonly metres: Readonly<Partial<Record<NearbyTarget, readonly (number | null)[]>>>;
  /** The nearest service along streets, as index in `names`. Null when it has no name. */
  readonly services: Readonly<Partial<Record<ScoredService, readonly (number | null)[]>>>;
  readonly names: readonly string[];
  /** Missing in files from before there were any. */
  readonly rides?: NearbyRides;
}

/** Puts walks along streets in place of the estimates, where they are known, and adds the ways by bike and car. */
export function withWalks(cells: readonly ScoreCell[], walks: NearbyWalks): ScoreCell[] {
  const indexes = new Map(walks.cells.map((cell, index) => [cell, index]));
  return cells.map((cell) => {
    const index = indexes.get(cell.cell);
    // A hexagon that is new since the walks were worked out.
    if (index === undefined) return cell;
    const metresTo = (target: NearbyTarget) => walks.metres[target]?.[index] ?? null;
    const service = (type: ScoredService): NearestService => {
      const metres = metresTo(type);
      if (metres === null) return cell.services[type];
      return { metres, name: walks.names[walks.services[type]?.[index] ?? -1] ?? null };
    };
    return {
      ...cell,
      greenM: metresTo('green') ?? cell.greenM,
      forestM: metresTo('forest') ?? cell.forestM,
      lakeM: metresTo('lake') ?? cell.lakeM,
      services: Object.fromEntries(
        scoredServices.map((type) => [type, service(type)]),
      ) as unknown as ScoreCell['services'],
      ...(walks.rides ? { rides: ridesFrom(walks.rides, index) } : {}),
    };
  });
}

function ridesFrom(rides: NearbyRides, index: number): Rides {
  const ride = (vehicle: Vehicle, target: NearbyTarget): NearestRide => ({
    seconds: rides[vehicle].seconds[target]?.[index] ?? null,
    name: rides.allNames[rides[vehicle].names[target]?.[index] ?? -1] ?? null,
  });
  return Object.fromEntries(
    vehicles.map((vehicle) => [
      vehicle,
      Object.fromEntries(
        // What the file does not have yet stays out.
        Object.keys(rides[vehicle].seconds).map((target) => [
          target,
          ride(vehicle, target as NearbyTarget),
        ]),
      ),
    ]),
  ) as unknown as Rides;
}
