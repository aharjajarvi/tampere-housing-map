import { score } from '../config';
import type { LonLat } from '../geo';
import { dwellingTypes, type DwellingType } from '../prices/types';
import type { CriterionSettings } from './scoring';
import { scoredServices } from './types';

/** Limits are in minutes, allowances included. */
export interface CarSettings extends CriterionSettings {
  /** Extra driving time, in whole per cent. */
  readonly trafficPercent: number;
  /** Parking and walking from the car. */
  readonly parkingMinutes: number;
}

/** A place to reach regularly, such as a workplace. */
export interface Destination {
  readonly id: string;
  readonly name: string;
  readonly position: LonLat;
  /** Arrival, as Finnish clock time. */
  readonly time: string;
  /** Limits are in minutes. */
  readonly transit: CriterionSettings;
  readonly car: CarSettings;
}

export const nature = ['green', 'forest', 'lake'] as const;
export type Nature = (typeof nature)[number];

/** Things that are good to have near home. */
export const amenities = [...nature, ...scoredServices] as const;
export type Amenity = (typeof amenities)[number];

/** Limits are in metres of walking. */
export type NearbySettings = Readonly<Record<Amenity, CriterionSettings>>;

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

export function startingTravel(): Pick<Destination, 'transit' | 'car'> {
  return {
    transit: { ...defaultTransit(), ruleOut: true },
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
      { enabled: isUsedAtFirst(amenity), ruleOut: false, ...score[amenity] },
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
        // Saved before there were car times.
        .map((place) =>
          isRecord(place) && !('car' in place) ? { ...place, car: defaultCar() } : place,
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
    if (isCriterion(criterion)) nearby[amenity] = criterion;
  }
  // Saved before forests had a rule of their own, when green areas started at weight 2.
  if (!('forest' in saved) && nearby.green.weight === 2)
    nearby.green = { ...nearby.green, weight: score.green.weight };
  return nearby;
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
  const { id, name, position, time, transit, car } = value;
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
    isCar(car)
  );
}

function isCar(value: unknown): value is CarSettings {
  if (!isRecord(value) || !isCriterion(value)) return false;
  const { trafficPercent, parkingMinutes } = value as Partial<CarSettings>;
  return (
    value.unacceptable <= score.car.maxMinutes &&
    isWholeUpTo(trafficPercent, score.maxTrafficPercent) &&
    isWholeUpTo(parkingMinutes, score.maxParkingMinutes)
  );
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
