import { coverage } from '../config';
import { nextWeekday, type DateRange } from '../time';

/** Everything the user can set about the reachable area, apart from the place. */
export interface CoverageSettings {
  readonly maxMinutes: number;
  /** Finnish date and time, as in `time.ts`. */
  readonly date: string;
  readonly time: string;
  /** Arrive at the place by the given time, rather than leave from it. */
  readonly arriveBy: boolean;
  /** The typical time over an hour, which needs an engine of one's own. */
  readonly typical: boolean;
  /** Colour by travel time, rather than show one area. */
  readonly bands: boolean;
  /** Outline areas by number of transfers. */
  readonly transfers: boolean;
}

/** Defaults, overridden by what is given. An unavailable date is not kept. */
export function initialSettings(
  given: Partial<CoverageSettings>,
  dates: DateRange,
  today: string,
): CoverageSettings {
  const { date } = given;
  return {
    maxMinutes: coverage.initialTravelTimeSec / 60,
    time: coverage.initialDepartureTime,
    arriveBy: false,
    typical: false,
    bands: true,
    transfers: true,
    ...given,
    date: date && dates.min <= date && date <= dates.max ? date : nextWeekday(dates, today),
  };
}
