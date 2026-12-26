import { walking } from '../config';
import type { LonLat } from '../geo';
import { decodePolyline } from './polyline';
import type { Trip, TripLeg, TripMode, TripProvider, TripQuery } from './types';

const TIMEOUT_MS = 10_000;
/** Twice what the scored times allow for (spec section 6.3). */
const MAX_FIRST_WALK_SEC = 2 * walking.maxEgressSec;

/** MOTIS tells kinds of trains apart; the app does not. */
const modes: Readonly<Record<string, TripMode>> = {
  WALK: 'walk',
  TRAM: 'tram',
  BUS: 'bus',
  COACH: 'bus',
  RAIL: 'train',
  SUBURBAN: 'train',
  REGIONAL_RAIL: 'train',
  REGIONAL_FAST_RAIL: 'train',
  LONG_DISTANCE: 'train',
  NIGHT_RAIL: 'train',
  HIGHSPEED_RAIL: 'train',
};

/**
 * Single trips from a MOTIS server of one's own. Not for the hosted service: every place
 * looked at is a request, and some of them are homes (spec section 6.2).
 */
export class MotisTripProvider implements TripProvider {
  readonly attribution: string;
  readonly #endpoint: string;

  constructor(options: { baseUrl: string; attribution: string }) {
    this.attribution = options.attribution;
    this.#endpoint = `${options.baseUrl.replace(/\/+$/, '')}/api/v6/plan`;
  }

  async trip(
    { origin, destination, arriveBy, maxMinutes }: TripQuery,
    signal?: AbortSignal,
  ): Promise<Trip | null> {
    const parameters = new URLSearchParams({
      fromPlace: format(origin),
      toPlace: format(destination),
      time: arriveBy.toISOString(),
      arriveBy: 'true',
      // The same as for the times that are scored.
      realtimeMode: 'OFF',
      useRoutedTransfers: 'true',
      // Only the last trip that is in time, not those of the hours before.
      numItineraries: '1',
      searchWindow: '0',
      // By default 15 minutes, which walks along streets exceed where the estimate does not.
      maxPreTransitTime: String(MAX_FIRST_WALK_SEC),
    });
    const timeout = AbortSignal.timeout(TIMEOUT_MS);
    const response = await fetch(`${this.#endpoint}?${parameters}`, {
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    if (!response.ok) throw new Error(`The routing engine returned ${response.status}`);
    const trip = parseTrip(await response.json());
    // Where nothing suits, the engine looks further back, even to the day before.
    const earliest = arriveBy.getTime() - maxMinutes * 60_000;
    return trip && trip.start.getTime() >= earliest ? trip : null;
  }
}

/** The trip that leaves last. One on foot only comes apart from the others. */
export function parseTrip(body: unknown): Trip | null {
  if (!isRecord(body) || !Array.isArray(body.itineraries) || !Array.isArray(body.direct))
    throw new Error('Unexpected response from the routing engine');
  const trips = [...body.itineraries, ...body.direct].map(toTrip);
  const [last] = trips.sort(
    (a, b) => b.start.getTime() - a.start.getTime() || a.end.getTime() - b.end.getTime(),
  );
  return last ?? null;
}

function toTrip(itinerary: unknown): Trip {
  if (!isRecord(itinerary) || !Array.isArray(itinerary.legs))
    throw new Error('Unexpected trip from the routing engine');
  return {
    start: toDate(itinerary.startTime),
    end: toDate(itinerary.endTime),
    legs: itinerary.legs.map(toLeg),
  };
}

function toLeg(leg: unknown): TripLeg {
  if (!isRecord(leg) || !isRecord(leg.legGeometry))
    throw new Error('Unexpected part of a trip from the routing engine');
  const { points, precision } = leg.legGeometry;
  const text = (value: unknown) => (typeof value === 'string' ? value : '');
  return {
    mode: modes[text(leg.mode)] ?? 'other',
    line: text(leg.routeShortName),
    from: isRecord(leg.from) ? text(leg.from.name) : '',
    to: isRecord(leg.to) ? text(leg.to.name) : '',
    start: toDate(leg.startTime),
    end: toDate(leg.endTime),
    path: decodePolyline(text(points), typeof precision === 'number' ? precision : 6),
  };
}

function toDate(value: unknown): Date {
  const date = new Date(typeof value === 'string' ? value : NaN);
  if (Number.isNaN(date.getTime())) throw new Error('Unexpected time from the routing engine');
  return date;
}

function format([lon, lat]: LonLat): string {
  return `${lat.toFixed(5)},${lon.toFixed(5)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
