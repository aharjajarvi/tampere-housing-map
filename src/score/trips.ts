import type { FeatureCollection, LineString } from 'geojson';
import type { ExpressionSpecification, FilterSpecification } from 'maplibre-gl';
import { score as config, transitStyle } from '../config';
import type { Overlay } from '../layers/types';
import type {
  StreetRoute,
  StreetRouteQuery,
  StreetProvider,
  Trip,
  TripLeg,
  TripMode,
  TripProvider,
  TripQuery,
  Vehicle,
} from '../routing/types';
import { vehicles } from '../routing/types';
import { strings } from '../strings';
import { finnishClock } from '../time';

/** The trip behind a travel time that is scored. */
export type TripRequest = {
  /** Of the criterion it is scored by. */
  readonly id: string;
  /** Of the destination. */
  readonly name: string;
} & (
  | {
      readonly by: 'transit';
      readonly query: TripQuery;
      /** From leaving to getting there, as scored. */
      readonly scoredSeconds: number;
    }
  | { readonly by: Vehicle; readonly query: StreetRouteQuery }
);

export type TripState =
  | { readonly status: 'loading' }
  | { readonly status: 'failed' }
  | { readonly status: 'ready'; readonly trip: Trip | StreetRoute | null };

/** Known trips, shared by all loaders for the visit. */
export type TripCache = Map<string, Trip | StreetRoute | null>;

type Ask = (request: TripRequest, signal: AbortSignal) => Promise<Trip | StreetRoute | null>;

/** Asks the engine for the way of travel. A request is made only for ways that have one. */
export function askEngines(
  transit: TripProvider | null,
  streets: Readonly<Record<Vehicle, StreetProvider>> | null,
): Ask {
  return (request, signal) => {
    const answer =
      request.by === 'transit'
        ? transit?.trip(request.query, signal)
        : streets?.[request.by].route(request.query, signal);
    return answer ?? Promise.resolve(null);
  };
}

const MAX_KNOWN = 200;

/** Loads the trips of one place at a time, and drops those of the place before. */
export class TripLoader {
  readonly #ask: Ask;
  readonly #known: TripCache;
  readonly #onChange: () => void;
  #requests: readonly TripRequest[] = [];
  /** Of the present requests, by key. */
  #states = new Map<string, TripState>();
  #pending: AbortController | null = null;

  constructor(ask: Ask, known: TripCache, onChange: () => void) {
    this.#ask = ask;
    this.#known = known;
    this.#onChange = onChange;
  }

  get trips(): readonly { readonly request: TripRequest; readonly state: TripState }[] {
    return this.#requests.map((request) => ({
      request,
      state: this.#states.get(keyOf(request)) ?? { status: 'loading' },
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
    for (const request of this.#requests) {
      const key = keyOf(request);
      const trip = this.#known.get(key);
      if (trip === undefined) void this.#request(request, pending.signal);
      else this.#states.set(key, { status: 'ready', trip });
    }
    this.#onChange();
  }

  async #request(request: TripRequest, signal: AbortSignal): Promise<void> {
    const key = keyOf(request);
    let state: TripState;
    try {
      const trip = await this.#ask(request, signal);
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

  #remember(key: string, trip: Trip | StreetRoute | null): void {
    this.#known.set(key, trip);
    const [oldest] = this.#known.keys();
    if (this.#known.size > MAX_KNOWN && oldest !== undefined) this.#known.delete(oldest);
  }
}

function keyOf({ by, query }: TripRequest): string {
  const when = 'arriveBy' in query ? query.arriveBy.getTime() : '';
  return `${by} ${query.origin.join()} ${query.destination.join()} ${when}`;
}
const keys = (requests: readonly TripRequest[]) => requests.map(keyOf).join('|');

/** A trip in words. */
export interface TripText {
  readonly title: string;
  /** Each with the colour of its line on the map. */
  readonly legs: readonly { readonly text: string; readonly color: string | null }[];
  /** Stands out below them. */
  readonly remark: string | null;
}

export function describeTrip(request: TripRequest, state: TripState): TripText {
  const { name } = request;
  const title =
    request.by === 'transit' ? strings.tripTo(name) : strings.byVehicleTo[request.by](name);
  if (state.status === 'loading')
    return { title, legs: [{ text: strings.tripLoading, color: null }], remark: null };
  if (state.status === 'failed') return { title, legs: [], remark: strings.tripFailed };
  const { trip } = state;
  if (request.by !== 'transit') {
    const { by } = request;
    if (!trip || !isStreetRoute(trip)) return { title, legs: [], remark: strings.noRouteBy[by] };
    const text = strings.routeBy[by](Math.ceil(trip.seconds / 60), trip.metres / 1000);
    return { title, legs: [{ text, color: vehicleColors[by] }], remark: null };
  }
  const { scoredSeconds } = request;
  const scoredMinutes = Math.ceil(scoredSeconds / 60);
  if (!trip || isStreetRoute(trip))
    return { title, legs: [], remark: strings.noTrip(scoredMinutes) };
  // Scored times can also be a few minutes too long, by the step between arrivals (6.7).
  const seconds = (trip.end.getTime() - trip.start.getTime()) / 1000;
  const isLonger = seconds - scoredSeconds > config.tripToleranceMin * 60;
  const start = finnishClock(trip.start);
  const times = strings.tripTimes(title, start, finnishClock(trip.end), minutesOf(trip));
  return {
    title: strings.byTransit(times, describeTransfers(transfersOf(trip))),
    legs: trip.legs.map((leg) => ({ text: describeLeg(leg), color: colorOf(leg.mode) })),
    remark: isLonger ? strings.tripDiffers(scoredMinutes) : null,
  };
}

const vehicleColors: Readonly<Record<Vehicle, string>> = {
  bike: config.bikeColor,
  car: config.carColor,
};

const isStreetRoute = (trip: Trip | StreetRoute): trip is StreetRoute => 'path' in trip;

const ridesOf = ({ legs }: Trip) => legs.filter(({ mode }) => mode !== 'walk');

/** Null when it is all on foot. */
function transfersOf(trip: Trip): number | null {
  const rides = ridesOf(trip).length;
  return rides === 0 ? null : rides - 1;
}

export function describeTransfers(transfers: number | null): string {
  return transfers === null ? strings.allOnFoot : strings.transfers(transfers);
}

/** For example "1 transfer: Bus 21, Tram 1". Null while the trip is not known. */
export function summarizeTrip(state: TripState): string | null {
  if (state.status !== 'ready' || !state.trip || isStreetRoute(state.trip)) return null;
  const rides = ridesOf(state.trip).map(({ mode, line }) =>
    strings.rideName(strings.tripModes[mode as Exclude<TripMode, 'walk'>], line),
  );
  const transfers = describeTransfers(transfersOf(state.trip));
  return rides.length === 0 ? transfers : strings.transfersAndRides(transfers, rides);
}

function describeLeg(leg: TripLeg): string {
  if (leg.mode === 'walk') return strings.walkLeg(minutesOf(leg));
  const { mode, line, from, to, start, end } = leg;
  return strings.rideLeg(strings.rideName(strings.tripModes[mode], line), {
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
  {
    readonly kind: 'walk' | 'ride' | Vehicle;
    readonly color: string;
    /** Steps back while another place is previewed. */
    readonly isFaded: boolean;
  }
>;

/** The preview is drawn last, on top of the selected place's trips. */
export function toLines(
  selected: TripLoader['trips'],
  preview: TripLoader['trips'] = [],
): TripLines {
  const lines = (trips: TripLoader['trips'], isFaded: boolean) =>
    trips.flatMap(({ request, state }) => {
      const trip = state.status === 'ready' ? state.trip : null;
      if (!trip) return [];
      const parts = isStreetRoute(trip)
        ? request.by === 'transit'
          ? []
          : [{ kind: request.by, color: vehicleColors[request.by], path: trip.path }]
        : trip.legs.map(({ mode, path }) => ({
            kind: mode === 'walk' ? ('walk' as const) : ('ride' as const),
            color: colorOf(mode),
            path,
          }));
      return (
        parts
          // One point makes no line.
          .filter(({ path }) => path.length > 1)
          .map(({ kind, color, path }) => ({
            type: 'Feature' as const,
            properties: { kind, color, isFaded },
            geometry: { type: 'LineString' as const, coordinates: [...path] },
          }))
      );
    });
  const previewed = lines(preview, false);
  return {
    type: 'FeatureCollection',
    features: [...lines(selected, previewed.length > 0), ...previewed],
  };
}

function colorOf(mode: TripMode): string {
  return mode === 'walk' || mode === 'other' ? config.walkColor : transitStyle.modeColors[mode];
}

export const TRIPS = 'score-trips';

export function tripOverlay(attribution: string): Overlay {
  const isKind = (kind: string): FilterSpecification => ['==', ['get', 'kind'], kind];
  const opacity: ExpressionSpecification = ['case', ['get', 'isFaded'], 0.35, 1];
  // Beside the ride, where both follow the same street.
  const offset: ExpressionSpecification = ['match', ['get', 'kind'], 'car', 5, 'bike', -5, 0];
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
        paint: {
          'line-color': '#fff',
          'line-width': ['match', ['get', 'kind'], [...vehicles], 8, 11],
          'line-offset': offset,
          'line-opacity': opacity,
        },
      },
      {
        id: `${TRIPS}-streets`,
        type: 'line',
        source: TRIPS,
        filter: ['in', ['get', 'kind'], ['literal', [...vehicles]]],
        layout,
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 4,
          'line-offset': offset,
          'line-opacity': opacity,
        },
      },
      {
        id: `${TRIPS}-ride`,
        type: 'line',
        source: TRIPS,
        filter: isKind('ride'),
        layout,
        paint: { 'line-color': ['get', 'color'], 'line-width': 6, 'line-opacity': opacity },
      },
      {
        id: `${TRIPS}-walk`,
        type: 'line',
        source: TRIPS,
        filter: isKind('walk'),
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 4,
          'line-dasharray': [1.5, 1],
          'line-opacity': opacity,
        },
      },
    ],
  };
}
