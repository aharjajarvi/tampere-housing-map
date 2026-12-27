import { score } from '../config';
import type { LonLat } from '../geo';
import type { Vehicle } from '../routing/types';
import { dwellingTypes, type DwellingType } from '../prices/types';
import type { CriterionSettings } from './scoring';
import { scoredServices } from './types';

/** What driving takes on top of the empty road. */
export interface Allowances {
  /** Extra driving time, in whole per cent. */
  readonly trafficPercent: number;
  /** Parking and walking from the car. */
  readonly parkingMinutes: number;
}

/** Limits are in minutes, allowances included. */
export interface CarSettings extends CriterionSettings, Allowances {}

/** A place to reach regularly, such as a workplace. */
export interface Destination {
  readonly id: string;
  readonly name: string;
  readonly position: LonLat;
  /** Arrival, as Finnish clock time. */
  readonly time: string;
  /** Limits are in minutes. */
  readonly transit: CriterionSettings;
  readonly bike: CriterionSettings;
  readonly car: CarSettings;
}

export const nature = ['green', 'forest', 'lake'] as const;
export type Nature = (typeof nature)[number];

/** Things that are good to have near home. */
export const amenities = [...nature, ...scoredServices] as const;
export type Amenity = (typeof amenities)[number];

/** Ways to get to what is nearby. */
export const nearbyWays = ['walk', 'bike', 'car'] as const;
export type NearbyWay = (typeof nearbyWays)[number];

/** Limits are in metres while only walking counts, and else in `minutes`. */
export interface NearbyCriterion extends CriterionSettings, Allowances {
  /** The quickest of these counts; at least one is on. */
  readonly by: Readonly<Record<NearbyWay, boolean>>;
  readonly minutes: Pick<CriterionSettings, 'ideal' | 'unacceptable'>;
}

export type NearbySettings = Readonly<Record<Amenity, NearbyCriterion>>;

/** Nobody chooses a home by the drive to a forest. */
export function waysTo(amenity: Amenity): readonly NearbyWay[] {
  return nature.some((each) => each === amenity) ? ['walk', 'bike'] : nearbyWays;
}

/** Those that count. Without times by bike and car it is always walking. */
export function waysUsed(
  amenity: Amenity,
  { by }: Pick<NearbyCriterion, 'by'>,
  hasRides: boolean,
): readonly NearbyWay[] {
  const used = hasRides ? waysTo(amenity).filter((way) => by[way]) : [];
  return used.length > 0 ? used : ['walk'];
}

/** Whether it is scored by the metres of a walk, rather than minutes. */
export function isInMetres(ways: readonly NearbyWay[]): boolean {
  return ways.every((way) => way === 'walk');
}

/** Criteria that are added and removed one by one; destinations have settings of their own. */
export type CriterionId = Amenity | 'price' | 'availability';

export type PriceKind = 'sale' | 'rent';

/** Limits are in euros per square metre. */
export interface PriceSettings extends CriterionSettings {
  readonly kind: PriceKind;
  readonly type: DwellingType;
  /** Fill in areas without a published price. Otherwise they get no score. */
  readonly estimate: boolean;
}

export interface ScoreSettings {
  /** Day of the public transport timetable, YYYY-MM-DD. Null for the next normal weekday. */
  readonly date: string | null;
  readonly destinations: readonly Destination[];
  readonly nearby: NearbySettings;
  /** Of the kind and dwelling type chosen in `price`. The ideal value is the higher one. */
  readonly availability: CriterionSettings;
  readonly price: PriceSettings;
  /** Whether to go on without a destination, rather than be asked for one. Not when left out. */
  readonly isWithoutDestination?: boolean;
}

export type PriceLimits = Pick<CriterionSettings, 'ideal' | 'unacceptable'>;

export function defaultTransit(): CriterionSettings {
  const { ideal, unacceptable, weight } = score.transit;
  return { enabled: true, ruleOut: false, ideal, unacceptable, weight };
}

export function defaultBike(): CriterionSettings {
  const { ideal, unacceptable, weight } = score.bike;
  return { enabled: false, ruleOut: false, ideal, unacceptable, weight };
}

export function defaultCar(): CarSettings {
  const { ideal, unacceptable, weight, trafficPercent, parkingMinutes } = score.car;
  const limits = { ideal, unacceptable, weight, trafficPercent, parkingMinutes };
  return { enabled: false, ruleOut: false, ...limits };
}

/**
 * A destination that was just set. It leaves out places over its limit, unlike other criteria: a
 * limit that does nothing is hard to understand (spec section 6.10).
 */
export function newDestination(name: string, position: LonLat): Destination {
  return {
    id: crypto.randomUUID(),
    name,
    position,
    time: score.initialArrivalTime,
    ...startingTravel(),
  };
}

export function startingTravel(): Pick<Destination, 'transit' | Vehicle> {
  return {
    transit: { ...defaultTransit(), ruleOut: true },
    bike: { ...defaultBike(), ruleOut: true },
    car: { ...defaultCar(), ruleOut: true },
  };
}

export function defaultNearby(): NearbySettings {
  // Not everyone needs the rest. Settings saved before there were any stay as they were, too.
  const isUsedAtFirst = (amenity: Amenity) =>
    amenity === 'grocery' || nature.some((each) => each === amenity);
  return Object.fromEntries(
    amenities.map((amenity) => [
      amenity,
      {
        enabled: isUsedAtFirst(amenity),
        ruleOut: false,
        ...score[amenity],
        by: { walk: true, bike: false, car: false },
        minutes: score.nearbyMinutes[amenity],
        trafficPercent: score.car.trafficPercent,
        parkingMinutes: score.car.parkingMinutes,
      },
    ]),
  ) as NearbySettings;
}

export function defaultPrice(limits: PriceLimits): PriceSettings {
  const { weight } = score.price;
  const choice = { kind: 'sale', type: 'flat2', estimate: true } as const;
  return { enabled: true, ruleOut: false, weight, ...choice, ...limits };
}

export function defaultAvailability(kind: PriceKind): CriterionSettings {
  const { weight } = score.availability;
  return { enabled: true, ruleOut: false, weight, ...score.availability[kind] };
}

/** Saved settings, without anything that is damaged or no longer allowed. Null for something else. */
export function parseSettings(saved: unknown): Partial<ScoreSettings> | null {
  if (!isRecord(saved)) return null;
  const destinations = Array.isArray(saved.destinations)
    ? saved.destinations
        // Saved before there were times by car or bike.
        .map((place) =>
          isRecord(place) ? { bike: defaultBike(), car: defaultCar(), ...place } : place,
        )
        .filter(isDestination)
        // Travel times are kept by id.
        .filter(({ id }, index, all) => all.findIndex((other) => other.id === id) === index)
        .slice(0, score.maxDestinations)
    : [];
  // Saved before there were estimates.
  const price = isRecord(saved.price) ? { estimate: true, ...saved.price } : null;
  return {
    date: isDate(saved.date) ? saved.date : null,
    destinations,
    nearby: loadNearby(saved.nearby),
    availability:
      isPrice(price) && isCriterion(saved.availability, true)
        ? saved.availability
        : defaultAvailability(isPrice(price) ? price.kind : 'sale'),
    ...(isPrice(price) ? { price } : {}),
    ...(saved.isWithoutDestination === true ? { isWithoutDestination: true } : {}),
  };
}

/** Starting values stand in for whatever is missing or damaged. */
function loadNearby(saved: unknown): NearbySettings {
  const nearby = { ...defaultNearby() };
  if (!isRecord(saved)) return nearby;
  for (const amenity of amenities) {
    const criterion = saved[amenity];
    if (!isCriterion(criterion)) continue;
    // Saved before there were other ways than walking.
    const all = { ...nearby[amenity], ...criterion };
    nearby[amenity] = isNearby(all, amenity)
      ? all
      : { ...nearby[amenity], ...onlyLimits(criterion) };
  }
  // Saved before forests had a rule of their own, when green areas started at weight 2.
  if (!('forest' in saved) && nearby.green.weight === 2)
    nearby.green = { ...nearby.green, weight: score.green.weight };
  return nearby;
}

function onlyLimits({ enabled, ruleOut, weight, ideal, unacceptable }: CriterionSettings) {
  return { enabled, ruleOut, weight, ideal, unacceptable };
}

function isNearby(
  value: Record<string, unknown> | NearbyCriterion,
  amenity: Amenity,
): value is NearbyCriterion {
  const { by, minutes } = value;
  return (
    isRecord(by) &&
    nearbyWays.every((way) => typeof by[way] === 'boolean') &&
    waysTo(amenity).some((way) => by[way] === true) &&
    isRecord(minutes) &&
    typeof minutes.ideal === 'number' &&
    typeof minutes.unacceptable === 'number' &&
    areValidLimits({ ideal: minutes.ideal, unacceptable: minutes.unacceptable }) &&
    minutes.unacceptable <= score.maxNearbyMinutes &&
    hasAllowances(value)
  );
}

function hasAllowances({
  trafficPercent,
  parkingMinutes,
}: Partial<Record<keyof Allowances, unknown>>) {
  return (
    isWholeUpTo(trafficPercent, score.maxTrafficPercent) &&
    isWholeUpTo(parkingMinutes, score.maxParkingMinutes)
  );
}

/** Whether limits can be used: both are given, and the ideal is the better one. */
export function areValidLimits(
  { ideal, unacceptable }: PriceLimits,
  isHigherBetter = false,
): boolean {
  const [low, high] = isHigherBetter ? [unacceptable, ideal] : [ideal, unacceptable];
  return Number.isFinite(low) && Number.isFinite(high) && 0 <= low && low < high;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isDate(value: unknown): value is string {
  return (
    typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value) && !Number.isNaN(Date.parse(value))
  );
}

function isCriterion(value: unknown, isHigherBetter = false): value is CriterionSettings {
  if (!isRecord(value)) return false;
  const { enabled, ruleOut, weight, ideal, unacceptable } = value;
  return (
    typeof enabled === 'boolean' &&
    typeof ruleOut === 'boolean' &&
    typeof weight === 'number' &&
    weight >= score.weights.min &&
    weight <= score.weights.max &&
    typeof ideal === 'number' &&
    typeof unacceptable === 'number' &&
    areValidLimits({ ideal, unacceptable }, isHigherBetter)
  );
}

function isDestination(value: unknown): value is Destination {
  if (!isRecord(value)) return false;
  const { id, name, position, time, transit, bike, car } = value;
  return (
    typeof id === 'string' &&
    typeof name === 'string' &&
    Array.isArray(position) &&
    position.length === 2 &&
    position.every((part) => Number.isFinite(part)) &&
    typeof time === 'string' &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(time) &&
    isCriterion(transit) &&
    transit.unacceptable <= score.transit.maxMinutes &&
    isCriterion(bike) &&
    bike.unacceptable <= score.bike.maxMinutes &&
    isCar(car)
  );
}

function isCar(value: unknown): value is CarSettings {
  if (!isRecord(value) || !isCriterion(value)) return false;
  return value.unacceptable <= score.car.maxMinutes && hasAllowances(value as Partial<CarSettings>);
}

export function isWholeUpTo(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= max;
}

function isPrice(value: unknown): value is PriceSettings {
  if (!isRecord(value) || !isCriterion(value)) return false;
  const { kind, type, estimate } = value as Partial<PriceSettings>;
  return (
    typeof estimate === 'boolean' &&
    (kind === 'sale' || (kind === 'rent' && type !== 'terraced')) &&
    dwellingTypes.some((known) => known === type)
  );
}
