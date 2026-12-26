import type { FeatureCollection, LineString } from 'geojson';
import { score as config, transitStyle } from '../config';
import type { Overlay } from '../layers/types';
import type { Trip, TripLeg, TripMode, TripProvider, TripQuery } from '../routing/types';
import { strings } from '../strings';
import { finnishClock } from '../time';

/** The trip behind a travel time that is scored. */
export interface TripRequest {
  /** Of the destination. */
  readonly name: string;
  readonly query: TripQuery;
  /** From leaving to getting there, as scored. */
  readonly scoredSeconds: number;
}

export type TripState =
  | { readonly status: 'loading' | 'failed' }
  | { readonly status: 'ready'; readonly trip: Trip | null };

/** Known trips, shared by all loaders for the visit. */
export type TripCache = Map<string, Trip | null>;

const MAX_KNOWN = 200;

/** Loads the trips of one place at a time, and drops those of the place before. */
export class TripLoader {
  readonly #provider: TripProvider;
  readonly #known: TripCache;
  readonly #onChange: () => void;
  #requests: readonly TripRequest[] = [];
  /** Of the present requests, by key. */
  #states = new Map<string, TripState>();
  #pending: AbortController | null = null;

  constructor(provider: TripProvider, known: TripCache, onChange: () => void) {
    this.#provider = provider;
    this.#known = known;
    this.#onChange = onChange;
  }

  get trips(): readonly { readonly request: TripRequest; readonly state: TripState }[] {
    return this.#requests.map((request) => ({
      request,
      state: this.#states.get(keyOf(request.query)) ?? { status: 'loading' },
    }));
  }

  /** Sends nothing for trips that are asked for already, or have failed. */
  show(requests: readonly TripRequest[]): void {
    const isSame = keys(requests) === keys(this.#requests);
    // Names and scored times may have changed all the same.
    this.#requests = requests;
    if (!isSame) this.retry();
  }

  /** Asks again for what is not known. */
  retry(): void {
    this.#pending?.abort();
    this.#states = new Map();
    const pending = new AbortController();
    this.#pending = pending;
    for (const { query } of this.#requests) {
      const key = keyOf(query);
      const trip = this.#known.get(key);
      if (trip === undefined) void this.#request(query, pending.signal);
      else this.#states.set(key, { status: 'ready', trip });
    }
    this.#onChange();
  }

  async #request(query: TripQuery, signal: AbortSignal): Promise<void> {
    const key = keyOf(query);
    let state: TripState;
    try {
      const trip = await this.#provider.trip(query, signal);
      this.#remember(key, trip);
      state = { status: 'ready', trip };
    } catch (error) {
      if (signal.aborted) return;
      console.error(error);
      state = { status: 'failed' };
    }
    if (signal.aborted) return;
    this.#states.set(key, state);
    this.#onChange();
  }

  #remember(key: string, trip: Trip | null): void {
    this.#known.set(key, trip);
    const [oldest] = this.#known.keys();
    if (this.#known.size > MAX_KNOWN && oldest !== undefined) this.#known.delete(oldest);
  }
}

const keyOf = ({ origin, destination, arriveBy }: TripQuery) =>
  `${origin.join()} ${destination.join()} ${arriveBy.getTime()}`;
const keys = (requests: readonly TripRequest[]) =>
  requests.map(({ query }) => keyOf(query)).join('|');

/** A trip in words. */
export interface TripText {
  readonly title: string;
  readonly legs: readonly string[];
  /** Stands out below them. */
  readonly remark: string | null;
}

export function describeTrip({ name, scoredSeconds }: TripRequest, state: TripState): TripText {
  const title = strings.tripTo(name);
  if (state.status !== 'ready') {
    const remark = state.status === 'failed' ? strings.tripFailed : null;
    return { title, legs: state.status === 'failed' ? [] : [strings.tripLoading], remark };
  }
  const { trip } = state;
  const scoredMinutes = Math.ceil(scoredSeconds / 60);
  if (!trip) return { title, legs: [], remark: strings.noTrip(scoredMinutes) };
  // Scored times can also be a few minutes too long, by the step between arrivals (6.7).
  const seconds = (trip.end.getTime() - trip.start.getTime()) / 1000;
  const isLonger = seconds - scoredSeconds > config.tripToleranceMin * 60;
  return {
    title: strings.tripTimes(
      title,
      finnishClock(trip.start),
      finnishClock(trip.end),
      minutesOf(trip),
    ),
    legs: trip.legs.map(describeLeg),
    remark: isLonger ? strings.tripDiffers(scoredMinutes) : null,
  };
}

function describeLeg(leg: TripLeg): string {
  if (leg.mode === 'walk') return strings.walkLeg(minutesOf(leg));
  const { mode, line, from, to, start, end } = leg;
  return strings.rideLeg(strings.tripModes[mode], line, {
    from,
    to,
    start: finnishClock(start),
    end: finnishClock(end),
  });
}

function minutesOf({ start, end }: Pick<Trip, 'start' | 'end'>): number {
  return Math.round((end.getTime() - start.getTime()) / 60_000);
}

export type TripLines = FeatureCollection<
  LineString,
  { readonly isPreview: boolean; readonly isWalk: boolean; readonly color: string }
>;

/** The preview is drawn first, so that the selected place's trips lie on top. */
export function toLines(
  selected: TripLoader['trips'],
  preview: TripLoader['trips'] = [],
): TripLines {
  const lines = (trips: TripLoader['trips'], isPreview: boolean) =>
    trips.flatMap(({ state }) =>
      (state.status === 'ready' ? (state.trip?.legs ?? []) : [])
        // One point makes no line.
        .filter(({ path }) => path.length > 1)
        .map(({ mode, path }) => ({
          type: 'Feature' as const,
          properties: { isPreview, isWalk: mode === 'walk', color: colorOf(mode) },
          geometry: { type: 'LineString' as const, coordinates: [...path] },
        })),
    );
  return {
    type: 'FeatureCollection',
    features: [...lines(preview, true), ...lines(selected, false)],
  };
}

function colorOf(mode: TripMode): string {
  return mode === 'walk' || mode === 'other' ? config.walkColor : transitStyle.modeColors[mode];
}

export const TRIPS = 'score-trips';

export function tripOverlay(attribution: string): Overlay {
  const width = (selected: number, preview: number) =>
    ['case', ['get', 'isPreview'], preview, selected] as ['case', ['get', string], number, number];
  const layout = { 'line-join': 'round', 'line-cap': 'round' } as const;
  return {
    id: TRIPS,
    label: strings.trips,
    attribution,
    initiallyVisible: false,
    isListed: false,
    sources: { [TRIPS]: { type: 'geojson', data: toLines([]) } },
    layers: [
      {
        id: `${TRIPS}-casing`,
        type: 'line',
        source: TRIPS,
        layout,
        paint: { 'line-color': '#fff', 'line-width': width(9, 5) },
      },
      {
        id: `${TRIPS}-ride`,
        type: 'line',
        source: TRIPS,
        filter: ['!', ['get', 'isWalk']],
        layout,
        paint: { 'line-color': ['get', 'color'], 'line-width': width(5, 2.5) },
      },
      {
        id: `${TRIPS}-walk`,
        type: 'line',
        source: TRIPS,
        filter: ['get', 'isWalk'],
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': width(4, 2.5),
          'line-dasharray': [1.5, 1],
        },
      },
    ],
  };
}
