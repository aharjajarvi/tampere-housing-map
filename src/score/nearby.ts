import { score as config, walking } from '../config';
import { strings } from '../strings';
import {
  isInMetres,
  waysUsed,
  type Amenity,
  type Nature,
  type NearbyCriterion,
  type NearbyWay,
} from './settings';
import { carMinutes } from './streetTimes';
import { scoredServices } from './types';
import type { Criterion, Place } from './view';

interface Way {
  readonly way: NearbyWay;
  /** Whole minutes, allowances included; Infinity beyond the longest that counts. */
  readonly minutes: number;
  readonly name: string | null;
}

/** The walk to something nearby in metres, or the quickest of the chosen ways in minutes. */
export function nearbyCriterion(
  amenity: Amenity,
  settings: NearbyCriterion,
  hasRides: boolean,
): Criterion {
  const ways = waysUsed(amenity, settings, hasRides);
  const inMetres = isInMetres(ways);
  const service = scoredServices.find((each) => each === amenity);
  const metresTo = ({ metres, services }: Place) =>
    service ? services[service].metres : metres[amenity as Nature];
  const wayOf = (place: Place) => quickestWay(place, amenity, ways, settings);
  const nameOf = (place: Place) =>
    (inMetres ? service && place.services[service].name : wayOf(place).name) ??
    strings.unnamedService;
  const limits = inMetres ? settings : { ...settings, ...settings.minutes };
  return {
    id: amenity,
    brief: strings.briefAmenities[amenity],
    settings: limits,
    // Without any in the whole study area, it is too far away.
    valueAt: (place) => (inMetres ? (metresTo(place) ?? Infinity) : wayOf(place).minutes),
    remark(value, place) {
      // Within the ideal limit, a nearer one would change nothing.
      const mayBeMissing =
        amenity === 'daycare' &&
        place.municipality !== config.city &&
        (value ?? Infinity) > limits.ideal;
      const { way, minutes } = inMetres ? { way: 'walk', minutes: 0 } : wayOf(place);
      const drive = way === 'car' ? Math.ceil((place.rides?.car[amenity]?.seconds ?? 0) / 60) : 0;
      return [
        way === 'car' && minutes !== Infinity && drive !== minutes ? strings.driveOnly(drive) : '',
        mayBeMissing ? strings.nearerDaycare : '',
      ]
        .filter((text) => text !== '')
        .join(' · ');
    },
    summarize(value, place) {
      if (inMetres)
        return value === null || value === Infinity
          ? strings.noneNearby
          : strings.walkMetres(value);
      if (value === null || value === Infinity) return strings.overMinutes(config.maxNearbyMinutes);
      // With one way to choose from, everybody knows which it is.
      return ways.length === 1
        ? strings.minutes(value)
        : strings.minutesBy[wayOf(place).way](value);
    },
    ...(service
      ? {
          footnote: (place: Place) =>
            !inMetres && wayOf(place).minutes === Infinity ? '' : nameOf(place),
        }
      : {}),
  };
}

/** Of equally quick ways, the first: walking before the bike before the car. */
export function quickestWay(
  { metres, services, rides }: Pick<Place, 'metres' | 'services' | 'rides'>,
  amenity: Amenity,
  ways: readonly NearbyWay[],
  allowances: Pick<NearbyCriterion, 'trafficPercent' | 'parkingMinutes'>,
): Way {
  const service = scoredServices.find((each) => each === amenity);
  const all = ways.map((way): Way => {
    if (way === 'walk') {
      const walk = service ? services[service].metres : metres[amenity as Nature];
      const seconds = walk === null ? Infinity : walk / walking.engineMetresPerSec;
      const name = service ? services[service].name : null;
      return { way, minutes: Math.ceil(seconds / 60), name };
    }
    const { seconds, name } = rides?.[way][amenity] ?? { seconds: null, name: null };
    if (seconds === null) return { way, minutes: Infinity, name };
    const minutes = way === 'car' ? carMinutes(seconds, allowances) : Math.ceil(seconds / 60);
    return { way, minutes, name };
  });
  const best = all.reduce((a, b) => (b.minutes < a.minutes ? b : a));
  return best.minutes > config.maxNearbyMinutes ? { ...best, minutes: Infinity } : best;
}
