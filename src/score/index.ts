import { cellToLatLng, latLngToCell } from 'h3-js';
import {
  LngLatBounds,
  Marker,
  type FilterSpecification,
  type GeoJSONSource,
  type Map as MapLibreMap,
} from 'maplibre-gl';
import { attributions } from '../attributions';
import { baseMap, coverage, score as config } from '../config';
import { loadProcessed } from '../data';
import type { StreetWalks } from '../coverage/walks';
import type { LonLat } from '../geo';
import type { LayerRegistry } from '../layers/registry';
import { hatching } from '../map/hatching';
import type { PriceData } from '../prices';
import { colorOf, type ColorScale } from '../quantiles';
import type { Readout } from '../readout';
import type { RoutingServer } from '../routing/create';
import type { CarRoutingProvider, RoutingProvider, TripProvider } from '../routing/types';
import { Shelf } from '../shelf';
import { strings } from '../strings';
import { createSwitcher } from '../switcher';
import {
  finnishDate,
  finnishTimeToInstant,
  isInRange,
  nextWeekday,
  selectableDates,
} from '../time';
import type { TransitMeta } from '../transit/types';
import { bestPlaces } from './best';
import { carMinutes, DestinationCarTimes } from './carTimes';
import { DestinationTimes } from './destinations';
import { LINES } from '../transit/overlays';
import { scoreCard } from './card';
import { homeCriteria, nearestPlace, typeForRooms, type HomePrice } from './homes';
import { createScorePanel, type SelectedPlace } from './panel';
import { listSources, type Fetched } from './sources';
import { unsettlingCriteria } from './stability';
import { priceLookup, priceYears, startingLimits, tableFor, typesFor } from './price';
import {
  amenities,
  defaultAvailability,
  defaultCar,
  defaultNearby,
  defaultPrice,
  defaultTransit,
  parseSettings,
  type Amenity,
  type Nature,
  type Destination,
  type PriceKind,
  type ScoreSettings,
} from './settings';
import { scoredServices, type ScoreCell } from './types';
import type { DwellingType } from '../prices/types';
import type { PanelTab } from './panel';
import {
  askEngines,
  describeTransfers,
  describeTrip,
  summarizeTrip,
  toLines,
  TripLoader,
  tripOverlay,
  TRIPS,
  type TripCache,
  type TripRequest,
} from './trips';
import {
  assess,
  describeParts,
  describeResult,
  scorePlaces,
  scoreScale,
  toShapes,
  type Criterion,
  type Place,
  type ScoredPlace,
} from './view';

const SCORE = 'score';
const INCOMPLETE = `${SCORE}-incomplete`;
const SELECTED = `${SCORE}-selected`;
/** Their colours would mix with the score's. */
const HIDDEN_WHILE_OPEN = ['prices', 'coverage', 'green-share'];
/** How long settings must rest before the best places are tried with other weights. */
const STABILITY_DELAY_MS = 150;

export async function loadScoreCells(): Promise<ScoreCell[]> {
  const cells = await loadProcessed<ScoreCell[]>('score/cells.json');
  // Data built by an earlier version would make every place look far from everything.
  if (cells.some((cell) => !('services' in cell)))
    throw new Error('score/cells.json is from an earlier version');
  return cells;
}

export interface AreaScore {
  readonly isOpen: boolean;
  /** Overlays that are hidden only until the panel closes. */
  readonly suspended: ReadonlySet<string>;
  /** Null outside residential areas, while loading, or with no criterion in use. */
  scoreAt(position: LonLat): ScoredPlace | null;
  /** Where the panel shows homes. */
  readonly homes: HTMLElement;
  /** Whether scores have to wait for travel times. */
  readonly isWaiting: boolean;
  /** Whether prices are for buying or renting. */
  readonly priceKind: PriceKind;
  setPriceKind(kind: PriceKind): void;
  readonly hasDestinations: boolean;
  showTab(tab: PanelTab): void;
  /**
   * Scores a home by its own price. Null outside the study area's residential parts, while
   * waiting, or with no criterion in use.
   */
  scoreHome(position: LonLat, price: HomePrice): ScoredHome | null;
  colorOf(home: ScoredHome): string | undefined;
  /** Shows a home's details in place of a hexagon's; `onReplaced` when they go away. */
  showHome(home: SelectedPlace | null, onReplaced?: () => void): void;
  /** Draws the trips from a home the pointer rests on; null when it has left. */
  previewTrips(position: LonLat | null): void;
  /** What is known of the trips from there, by criterion, for the hover box. */
  tripNotes(position: LonLat): ReadonlyMap<string, string>;
  flyTo(position: LonLat): void;
  /** Moves the map to show all of the positions. */
  fitTo(positions: readonly LonLat[]): void;
  /** Hands the next click on the map to `onPick`; null stops waiting for it. */
  pick(onPick: ((position: LonLat) => void) | null): void;
  /** Scores may have changed, or the panel has opened or closed. */
  onChange(listener: () => void): void;
}

export interface ScoredHome {
  readonly scored: ScoredPlace;
  /** What it was scored by. */
  readonly criteria: readonly Criterion[];
  /** Average €/m² of homes with as many rooms in its postal area; null when not known. */
  readonly areaPrice: number | null;
}

interface Options {
  readonly container: HTMLElement;
  readonly toggle: HTMLButtonElement;
  readonly readout: Readout;
  readonly provider: RoutingProvider;
  /** Null when walks have to be estimated. */
  readonly walks: StreetWalks | null;
  /** Null when there is no engine for car times. */
  readonly carProvider: CarRoutingProvider | null;
  /** Null when there is no engine for single trips. */
  readonly tripProvider: TripProvider | null;
  /** Where the two get their times from. */
  readonly server: RoutingServer;
  readonly carServer: RoutingServer | null;
  /** When the data files were downloaded, if known. */
  readonly fetched: Fetched;
  readonly feed: TransitMeta;
  readonly prices: PriceData;
  readonly cells: readonly ScoreCell[];
  /** The panel opened or closed. */
  readonly onToggle: () => void;
}

/** Scores residential hexagons by the user's own criteria. The map's style must have loaded. */
export function addScore(map: MapLibreMap, registry: LayerRegistry, options: Options): AreaScore {
  const { container, toggle, readout, provider, carProvider, tripProvider } = options;
  const { feed, prices, cells } = options;
  const today = finnishDate();
  const dates = selectableDates(feed, today);
  /** A chosen day that has passed gives way to the next normal weekday. */
  const arrivalDay = () =>
    settings.date !== null && isInRange(settings.date, dates)
      ? settings.date
      : nextWeekday(dates, today);
  const places = toPlaces(cells, prices);
  const initialPrice = () => defaultPrice(startingLimits('sale', 'flat2', prices));

  const startingSettings = (): ScoreSettings => ({
    date: null,
    destinations: [],
    nearby: defaultNearby(),
    price: initialPrice(),
    availability: defaultAvailability('sale'),
  });
  /** What is missing or damaged gets its starting value. */
  const parse = (saved: unknown): ScoreSettings | null => {
    const parsed = parseSettings(saved);
    return parsed && { ...startingSettings(), ...parsed };
  };
  const profiles = new Shelf<ScoreSettings>({
    storage: localStorage,
    key: 'score-profiles',
    formerKey: 'score-settings',
    parse,
    firstName: strings.switchers.profiles.firstName,
    empty: startingSettings,
  });
  const profileSwitcher = createSwitcher({
    shelf: profiles,
    kind: 'profiles',
    parse,
    start: (current) => current,
    onSwitch() {
      settings = profiles.active.content;
      setAdding(false);
      showSettings();
      if (isOpen) refresh();
    },
  });

  let settings: ScoreSettings = profiles.active.content;
  let criteria: readonly Criterion[] = [];
  let scored: ReadonlyMap<string, ScoredPlace> | null = null;
  let selectedCell: string | null = null;
  let isOpen = false;
  let isAdding = false;
  let isWaiting = true;
  let onPick: ((position: LonLat) => void) | null = null;
  let home: { readonly details: SelectedPlace; readonly onReplaced: () => void } | null = null;
  const homes = document.createElement('section');
  const listeners: (() => void)[] = [];
  const placesByCell = new Map(places.map((place) => [place.cell, place]));
  /** Of the places on the map, for the hover box. */
  let scale: ColorScale | null = null;
  let ascendingScores: readonly number[] = [];
  let stabilityTimer: ReturnType<typeof setTimeout> | undefined;
  const suspended = new Set<string>();
  const markers = new Map<string, Marker>();
  const { ownStepMin, hostedStepMin } = config.arrivals;
  const stepMin = options.server.place === 'hosted' ? hostedStepMin : ownStepMin;
  const times = new DestinationTimes(
    provider,
    stepMin,
    () => {
      if (isOpen) refresh();
    },
    options.walks,
  );

  const carTimes =
    carProvider &&
    new DestinationCarTimes(
      carProvider,
      places.map(({ cell }) => cell),
      () => {
        if (isOpen) refresh();
      },
    );

  const knownTrips: TripCache = new Map();
  const ask = askEngines(tripProvider, carProvider);
  const hasTrips = tripProvider !== null || carProvider !== null;
  const selectedTrips = hasTrips ? new TripLoader(ask, knownTrips, showTrips) : null;
  const previewedTrips = hasTrips ? new TripLoader(ask, knownTrips, drawTrips) : null;
  let previewTimer: ReturnType<typeof setTimeout> | undefined;
  /** The place whose trips are previewed, or about to be. */
  let previewed: string | null = null;

  const panel = createScorePanel(
    container,
    dates,
    carTimes !== null,
    {
      onClose: () => setOpen(false),
      onReset() {
        change({
          ...startingSettings(),
          destinations: settings.destinations.map((place) => ({
            ...place,
            transit: defaultTransit(),
            car: defaultCar(),
          })),
        });
        showSettings();
      },
      onAdding: setAdding,
      onDate: (date) => change({ ...settings, date }),
      onRemove(id) {
        change({ ...settings, destinations: settings.destinations.filter((d) => d.id !== id) });
        showSettings();
      },
      onDestination(id, next) {
        changeDestination(id, next);
        if (next.name !== undefined) showSettings();
      },
      onTransit(id, next) {
        const destination = settings.destinations.find((candidate) => candidate.id === id);
        if (destination) changeDestination(id, { transit: { ...destination.transit, ...next } });
      },
      onCar(id, next) {
        const destination = settings.destinations.find((candidate) => candidate.id === id);
        if (destination) changeDestination(id, { car: { ...destination.car, ...next } });
      },
      onNearby(amenity, next) {
        const { nearby } = settings;
        change({ ...settings, nearby: { ...nearby, [amenity]: { ...nearby[amenity], ...next } } });
      },
      onSwitch(id, enabled) {
        const { nearby, price, availability } = settings;
        if (id === 'price') change({ ...settings, price: { ...price, enabled } });
        else if (id === 'availability')
          change({ ...settings, availability: { ...availability, enabled } });
        else change({ ...settings, nearby: { ...nearby, [id]: { ...nearby[id], enabled } } });
        showSettings();
      },
      onAvailability: (next) =>
        change({ ...settings, availability: { ...settings.availability, ...next } }),
      onPrice: (next) => change({ ...settings, price: { ...settings.price, ...next } }),
      onTravel: (id, { transit, car }) => {
        const destination = settings.destinations.find((candidate) => candidate.id === id);
        if (!destination) return;
        changeDestination(id, {
          transit: { ...destination.transit, enabled: transit },
          car: { ...destination.car, enabled: car },
        });
      },
      onPriceChoice: choosePrice,
      onRetry: (id, by) => {
        if (by === 'car') carTimes?.retry(id);
        else times.retry(id);
      },
      onBest(cell) {
        const place = scored?.get(cell)?.place;
        if (!place) return;
        select(cell);
        flyTo(place.position);
      },
      onDeselect: () => select(null),
      onRetryTrips: () => selectedTrips?.retry(),
    },
    homes,
    profileSwitcher.element,
  );

  map.addImage(INCOMPLETE, hatching(config.incompleteColor));
  registry.register({
    id: SCORE,
    label: strings.scoreTitle,
    attribution: [
      attributions.corineHomes,
      attributions.tampereServices,
      attributions.openStreetMapServices,
      attributions.statFin,
      provider.attribution,
    ]
      .concat(carProvider?.attribution ?? [])
      .join(' | '),
    beforeId: baseMap.waterLayerId,
    initiallyVisible: false,
    isListed: false,
    sources: {
      [SCORE]: { type: 'geojson', data: toShapes([], null) },
    },
    layers: [
      {
        id: SCORE,
        type: 'fill',
        source: SCORE,
        filter: ['has', 'color'],
        paint: {
          'fill-color': ['get', 'color'],
          'fill-opacity': config.opacity,
          // Antialiasing would draw the edges between cells.
          'fill-antialias': false,
        },
      },
      {
        id: INCOMPLETE,
        type: 'fill',
        source: SCORE,
        filter: ['!', ['has', 'color']],
        paint: { 'fill-pattern': INCOMPLETE },
      },
      {
        id: `${SELECTED}-casing`,
        type: 'line',
        source: SCORE,
        filter: isCell(null),
        paint: { 'line-color': '#fff', 'line-width': 7 },
      },
      {
        id: SELECTED,
        type: 'line',
        source: SCORE,
        filter: isCell(null),
        paint: { 'line-color': '#111', 'line-width': 3 },
      },
    ],
  });

  registry.onChange(() => {
    // Whoever switches a hidden overlay back on decides about it from then on.
    for (const id of suspended) if (registry.isVisible(id)) suspended.delete(id);
  });

  function change(next: ScoreSettings): void {
    settings = next;
    profiles.save(settings);
    profileSwitcher.refresh();
    if (isOpen) refresh();
  }

  function choosePrice(kind: PriceKind, type: DwellingType): void {
    // Limits for one kind of price make no sense for another.
    const limits = startingLimits(kind, type, prices);
    const availability =
      kind === settings.price.kind
        ? settings.availability
        : { ...settings.availability, ...config.availability[kind] };
    const price = { ...settings.price, kind, type, ...limits };
    change({ ...settings, price, availability });
    showSettings();
  }

  /** The trips behind the scored times of a place; those too long to be scored have none. */
  function tripsFrom(origin: LonLat, cell: string): TripRequest[] {
    return settings.destinations.flatMap((destination) => [
      ...transitTripFrom(origin, cell, destination),
      ...driveFrom(origin, cell, destination),
    ]);
  }

  function driveFrom(
    origin: LonLat,
    cell: string,
    { id, name, position, car }: Destination,
  ): TripRequest[] {
    const seconds = (car.enabled ? carTimes?.times(id)?.get(cell) : null) ?? null;
    if (seconds === null || seconds === Infinity) return [];
    const query = { origin, destination: position, maxMinutes: config.car.maxMinutes };
    return [{ by: 'car', id: carCriterionId(id), name, query }];
  }

  function transitTripFrom(
    origin: LonLat,
    cell: string,
    { id, name, position, time, transit }: Destination,
  ): TripRequest[] {
    const scoredTime = tripProvider && transit.enabled ? times.times(id)?.get(cell) : undefined;
    if (!scoredTime) return [];
    const latest = finnishTimeToInstant(arrivalDay(), time).getTime();
    const arriveBy = new Date(latest - scoredTime.waitMinutes * 60_000);
    const maxMinutes = config.transit.maxMinutes + config.tripExtraMin;
    const query = { origin, destination: position, arriveBy, maxMinutes };
    return [{ by: 'transit', id, name, query, scoredSeconds: scoredTime.seconds }];
  }

  function loadSelectedTrips(): void {
    const origin = home
      ? home.details.position
      : selectedCell === null
        ? undefined
        : placesByCell.get(selectedCell)?.position;
    // A home can stand just outside the hexagon it is scored by.
    const cell = origin && nearestPlace(cellAt(origin), placesByCell)?.cell;
    selectedTrips?.show(origin && cell !== undefined ? tripsFrom(origin, cell) : []);
    showTrips();
  }

  function showTrips(): void {
    const trips = selectedTrips?.trips ?? [];
    panel.showTrips(
      trips.map(({ request, state }) => describeTrip(request, state)),
      trips.some(({ state }) => state.status === 'failed'),
    );
    drawTrips();
  }

  function drawTrips(): void {
    const lines = toLines(selectedTrips?.trips ?? [], previewedTrips?.trips);
    map.getSource<GeoJSONSource>(TRIPS)?.setData(lines);
    // Trips have the colours of the lines, and would not stand out among them.
    registry.setFaded(LINES, lines.features.length > 0 ? config.fadedLines : 1);
    // The box tells more now, and may cover them.
    readout.refresh();
  }

  /** What is known of the trips from exactly this place, by criterion. */
  function tripNotes(origin: LonLat): Map<string, string> {
    const known = [...(previewedTrips?.trips ?? []), ...(selectedTrips?.trips ?? [])];
    return new Map(
      known.flatMap(({ request, state }) => {
        const text = request.query.origin.join() === origin.join() ? summarizeTrip(state) : null;
        return text === null ? [] : [[request.id, text] as const];
      }),
    );
  }

  /** The lines the hover box should not cover: those from where the pointer is. */
  readout.avoid = () => {
    const previewing = (previewedTrips?.trips ?? []).length > 0;
    const trips = (previewing ? previewedTrips : selectedTrips)?.trips ?? [];
    return toLines(trips).features.map(({ geometry }) => geometry.coordinates as LonLat[]);
  };

  /** Waits until the pointer rests, so that moving across the map sends nothing. */
  function previewFrom(origin: LonLat | null, cell: string | null): void {
    const key = origin && cell !== null ? origin.join() : null;
    if (key !== previewed) {
      previewed = null;
      previewedTrips?.show([]);
    }
    clearTimeout(previewTimer);
    if (!origin || cell === null || key === previewed) return;
    previewTimer = setTimeout(() => {
      previewed = key;
      previewedTrips?.show(tripsFrom(origin, cell));
    }, config.tripPreviewDelayMs);
  }

  function flyTo(center: LonLat): void {
    map.flyTo({ center, zoom: Math.max(map.getZoom(), 13), padding: padding() });
  }

  function changeDestination(id: string, next: Partial<Destination>): void {
    change({
      ...settings,
      destinations: settings.destinations.map((d) => (d.id === id ? { ...d, ...next } : d)),
    });
  }

  const lookups = new Map<string, ReturnType<typeof priceLookup>>();
  function priceAt({ kind, type }: ScoreSettings['price']): ReturnType<typeof priceLookup> {
    const key = `${kind} ${type}`;
    const lookup = lookups.get(key) ?? priceLookup(kind, type, prices);
    lookups.set(key, lookup);
    return lookup;
  }

  function showSettings(): void {
    panel.showSettings(settings, arrivalDay(), typesFor);
    showStatuses();
  }

  function showStatuses(): void {
    for (const { id } of settings.destinations) {
      const status = times.status(id);
      panel.showStatus(id, 'transit', status);
      if (carTimes) panel.showStatus(id, 'car', carTimes.status(id));
    }
    showSources();
  }

  function showSources(): void {
    const has = (by: 'transit' | 'car', status: string) =>
      settings.destinations.some(({ id }) =>
        by === 'transit' ? times.status(id) === status : carTimes?.status(id) === status,
      );
    panel.showSources(
      listSources({
        server: options.server,
        carServer: options.carServer,
        isFailing: has('transit', 'failed'),
        isCarFailing: has('car', 'failed'),
        feed,
        fetched: options.fetched,
        priceKind: settings.price.kind,
        priceTable: tableFor(settings.price.kind, prices),
      }),
    );
  }

  /** Recalculates everything that depends on the settings and travel times. */
  function refresh(): void {
    previewFrom(null, null);
    times.update(settings.destinations, arrivalDay());
    carTimes?.update(settings.destinations);
    showMarkers();
    showStatuses();
    criteria = [
      ...settings.destinations.flatMap((destination) => [
        transitCriterion(destination, times),
        ...(carTimes ? [carCriterion(destination, carTimes)] : []),
      ]),
      ...amenities.map((amenity) => nearbyCriterion(amenity, settings)),
      priceCriterion(
        settings,
        priceAt(settings.price),
        priceYears(tableFor(settings.price.kind, prices)),
      ),
      availabilityCriterion(
        settings,
        priceAt(settings.price),
        priceYears(tableFor(settings.price.kind, prices)),
      ),
    ];
    isWaiting = settings.destinations.some(
      ({ id, transit, car }) =>
        (transit.enabled && !times.times(id)) || (carTimes && car.enabled && !carTimes.times(id)),
    );
    // Without travel times every place would wrongly look incomplete.
    scored = isWaiting ? null : scorePlaces(places, criteria);
    const all = [...(scored?.values() ?? [])];
    scale = scoreScale(all);
    ascendingScores = all
      .flatMap(({ result }) => (result.status === 'scored' ? [result.score] : []))
      .sort((a, b) => a - b);
    map.getSource<GeoJSONSource>(SCORE)?.setData(toShapes(all, scale));
    const ranked = all.flatMap(({ place, result }) =>
      result.status === 'scored' ? [{ ...place, score: result.score, result }] : [],
    );
    const best = bestPlaces(ranked, config.bestCount, config.bestSpacingMetres);
    panel.showResults(
      best.map((place) => ({
        ...place,
        name: place.areaName,
        isEstimate:
          settings.price.enabled && priceAt(settings.price)(place.postalCode)?.basis !== 'area',
      })),
      scale,
      isWaiting ? strings.scoreWaiting : scored ? null : strings.noCriteria,
      settings.destinations.some(
        ({ transit, car }) => transit.enabled || (carTimes && car.enabled),
      ) || amenities.some((amenity) => settings.nearby[amenity].enabled)
        ? null
        : strings.onlyPrice,
    );
    // After the map is drawn, and not for every step of a slider on the move.
    clearTimeout(stabilityTimer);
    stabilityTimer = setTimeout(() => {
      const { bestCount, bestSpacingMetres } = config;
      const unsettling = unsettlingCriteria(ranked, best, criteria, bestCount, bestSpacingMetres);
      if (unsettling) panel.showStability(new Map([...unsettling].map(describeStability)));
    }, STABILITY_DELAY_MS);
    showSelected();
    readout.hide();
    notify();
  }

  function describeStability([cell, ids]: [string, readonly string[]]): [string, string] {
    const names = criteria.flatMap(({ id, brief }) => (ids.includes(id) ? [brief] : []));
    return [cell, names.length === 0 ? strings.steady : strings.dependsOn(names)];
  }

  function notify(): void {
    for (const listener of listeners) listener();
  }

  function showMarkers(): void {
    for (const [id, marker] of markers) {
      if (settings.destinations.some((destination) => destination.id === id)) continue;
      marker.remove();
      markers.delete(id);
    }
    for (const { id, name, position } of settings.destinations) {
      let marker = markers.get(id);
      if (!marker) {
        const created = new Marker({ color: config.markerColor, draggable: true });
        created.on('dragend', () =>
          changeDestination(id, { position: created.getLngLat().wrap().toArray() }),
        );
        markers.set(id, created);
        marker = created;
      }
      marker.setLngLat(position).addTo(map);
      marker.getElement().title = name;
    }
  }

  function select(cell: string | null): void {
    selectedCell = cell;
    previewFrom(null, null);
    showHome(null);
    for (const layer of [`${SELECTED}-casing`, SELECTED]) map.setFilter(layer, isCell(cell));
    showSelected();
  }

  function showHome(details: SelectedPlace | null, onReplaced: () => void = () => undefined): void {
    const previous = home;
    home = null;
    // The same caller may only be updating what it shows.
    if (previous && previous.onReplaced !== onReplaced) previous.onReplaced();
    if (details) {
      if (selectedCell !== null) select(null);
      home = { details, onReplaced };
    }
    showSelected();
  }

  function showSelected(): void {
    showDetails();
    loadSelectedTrips();
  }

  function showDetails(): void {
    if (home) {
      panel.showSelected(home.details);
      return;
    }
    const found = selectedCell === null ? undefined : scored?.get(selectedCell);
    panel.showSelected(
      found
        ? {
            title: found.place.areaName,
            result: describeResult(found.result),
            parts: describeParts(found, criteria),
          }
        : null,
    );
  }

  function setAdding(adding: boolean): void {
    if (adding) pick(null);
    isAdding = adding;
    showPicking();
    panel.showAdding(adding);
  }

  function pick(next: typeof onPick): void {
    if (next && isAdding) setAdding(false);
    onPick = next;
    showPicking();
  }

  function showPicking(): void {
    const isPicking = isAdding || onPick !== null;
    // The next click sets a place, also on top of a line or stop.
    registry.areClicksPaused = isPicking;
    map.getCanvasContainer().classList.toggle('picking', isPicking);
  }

  function setOpen(open: boolean): void {
    if (open === isOpen) return;
    isOpen = open;
    previewFrom(null, null);
    container.hidden = !open;
    document.body.classList.toggle('score-open', open);
    // Keeps the hover box out from under the panel.
    readout.panel = open ? container : null;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      for (const id of HIDDEN_WHILE_OPEN) {
        if (!registry.isVisible(id)) continue;
        registry.setVisible(id, false);
        suspended.add(id);
      }
      refresh();
    } else {
      setAdding(false);
      pick(null);
      select(null);
      for (const marker of markers.values()) marker.remove();
      const hidden = [...suspended];
      suspended.clear();
      for (const id of hidden) registry.setVisible(id, true);
      readout.hide();
      toggle.focus();
    }
    registry.setVisible(SCORE, open);
    if (hasTrips) {
      const credits = [tripProvider?.attribution, carProvider?.attribution];
      // Only now, as what is registered last is drawn on top of all lines.
      if (!map.getSource(TRIPS))
        registry.register(tripOverlay(credits.filter((credit) => credit).join(' | ')));
      registry.setVisible(TRIPS, open);
    }
    options.onToggle();
    notify();
  }

  const cellAt = ([lon, lat]: LonLat) => latLngToCell(lat, lon, coverage.h3Resolution);

  map.on('click', (event) => {
    if (!isOpen) return;
    const { target } = event.originalEvent;
    if (target instanceof Element && target.closest('.maplibregl-marker')) return;
    const position = event.lngLat.wrap().toArray();
    if (isAdding) {
      const number = settings.destinations.length + 1;
      const destination: Destination = {
        id: crypto.randomUUID(),
        name: strings.newDestination(number),
        position,
        time: config.initialArrivalTime,
        transit: defaultTransit(),
        car: defaultCar(),
      };
      // Other handlers of this same click must still see that clicks are paused.
      setTimeout(() => setAdding(false));
      change({ ...settings, destinations: [...settings.destinations, destination] });
      showSettings();
      return;
    }
    if (onPick) {
      const use = onPick;
      setTimeout(() => pick(null));
      use(position);
      return;
    }
    if (map.getContainer().querySelector('.maplibregl-popup')) return;
    if (registry.isClickable(event.point)) return;
    const cell = cellAt(position);
    select(scored?.has(cell) ? cell : null);
  });
  map.on('mousemove', ({ lngLat, originalEvent: { target } }) => {
    if (!isOpen) return;
    // Homes tell themselves when the pointer is on them.
    if (target instanceof Element && target.closest('.home-marker')) return;
    const cell = cellAt(lngLat.wrap().toArray());
    const isFree =
      !isAdding &&
      !onPick &&
      cell !== selectedCell &&
      !(target instanceof Element && target.closest('.maplibregl-marker'));
    const place = isFree ? scored?.get(cell)?.place : undefined;
    previewFrom(place?.position ?? null, place?.cell ?? null);
  });
  for (const event of ['mouseout', 'movestart'] as const)
    map.on(event, () => previewFrom(null, null));

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isAdding) setAdding(false);
  });
  toggle.addEventListener('click', () => setOpen(!isOpen));

  const scoreAt = (position: LonLat) => scored?.get(cellAt(position)) ?? null;
  readout.add(({ lngLat }) => {
    if (!isOpen) return null;
    const found = scoreAt(lngLat.wrap().toArray());
    if (!found) return null;
    const { result } = found;
    const trips = tripNotes(found.place.position);
    if (result.status !== 'scored') {
      const color = result.status === 'ruled-out' ? config.ruledOutColor : undefined;
      return scoreCard(found, criteria, { color, topShare: null }, { trips });
    }
    const topShare =
      1 - ascendingScores.findIndex((score) => score >= result.score) / ascendingScores.length;
    const color = scale ? colorOf(result.score, scale) : undefined;
    return scoreCard(found, criteria, { color, topShare }, { trips });
  });

  showSettings();
  toggle.hidden = false;
  return {
    get isOpen() {
      return isOpen;
    },
    suspended,
    scoreAt,
    homes,
    get isWaiting() {
      return isWaiting;
    },
    get priceKind() {
      return settings.price.kind;
    },
    get hasDestinations() {
      return settings.destinations.length > 0;
    },
    showTab: (tab) => panel.showTab(tab),
    setPriceKind(kind) {
      const { type } = settings.price;
      const types = typesFor(kind);
      choosePrice(kind, types.includes(type) ? type : 'flat2');
    },
    scoreHome(position, price) {
      const place = isWaiting ? undefined : nearestPlace(cellAt(position), placesByCell);
      if (!place) return null;
      const type = typeForRooms(price.rooms) ?? settings.price.type;
      // The home is compared with others of its size, whatever size is looked for.
      const area = priceCriterion(
        { ...settings, price: { ...settings.price, type } },
        priceAt({ ...settings.price, type }),
        priceYears(tableFor(settings.price.kind, prices)),
      );
      const own = homeCriteria(
        criteria.map((criterion) => (criterion.id === area.id ? area : criterion)),
        price,
      );
      const result = assess(place, own);
      return result && { scored: { place, result }, criteria: own, areaPrice: area.valueAt(place) };
    },
    colorOf({ scored: { result } }) {
      if (result.status === 'ruled-out') return config.ruledOutColor;
      return result.status === 'scored' && scale ? colorOf(result.score, scale) : undefined;
    },
    showHome,
    previewTrips(position) {
      const place = position && isOpen && nearestPlace(cellAt(position), placesByCell);
      previewFrom(place ? position : null, place ? place.cell : null);
    },
    tripNotes,
    flyTo,
    fitTo(positions) {
      const [first] = positions;
      if (!first) return;
      const bounds = new LngLatBounds(first, first);
      for (const position of positions) bounds.extend(position);
      const { left, right } = padding();
      // The map keeps the padding of the last flight, and adds it to what is given here.
      const kept = map.getPadding();
      const free = {
        top: 40,
        bottom: 80,
        left: left + 60 - (kept.left ?? 0),
        right: right + 40 - (kept.right ?? 0),
      };
      map.fitBounds(bounds, { padding: free, maxZoom: 14 });
    },
    pick,
    onChange: (listener) => listeners.push(listener),
  };
}

function isCell(cell: string | null): FilterSpecification {
  return ['==', ['get', 'cell'], cell ?? ''];
}

function toPlaces(cells: readonly ScoreCell[], { areas }: PriceData): Place[] {
  const known = new Map(
    areas.features.map(({ properties }) => [properties.postalCode, properties]),
  );
  return cells.map(({ cell, postalCode, greenM, forestM, lakeM, services }) => {
    const [lat, lon] = cellToLatLng(cell);
    const { name = '', municipality = '' } = known.get(postalCode) ?? {};
    const areaName = strings.postalArea(postalCode, name, municipality);
    const metres = { green: greenM, forest: forestM, lake: lakeM };
    const position: LonLat = [lon, lat];
    return { cell, position, postalCode, municipality, areaName, metres, services };
  });
}

function transitCriterion(
  { id, name, time: arrival, transit }: Destination,
  destinationTimes: DestinationTimes,
): Criterion {
  const times = destinationTimes.times(id);
  return {
    id,
    label: strings.transitTo(name),
    brief: strings.briefTransit(name),
    settings: transit,
    // Beyond the longest trip the routing engine is asked for, the time is only known to be long.
    // Whole minutes, as shown, so that anyone can work out the points.
    valueAt: ({ cell }) => {
      if (!times) return null;
      const time = times.get(cell);
      return time ? Math.ceil(time.seconds / 60) : Infinity;
    },
    describe(value, { cell }) {
      if (value === null) return strings.noTravelTime;
      if (value === Infinity) return strings.overMinutes(config.transit.maxMinutes);
      const wait = times?.get(cell)?.waitMinutes ?? 0;
      return wait === 0 ? strings.minutes(value) : strings.tripAndWait(value, wait, arrival);
    },
    summarize(value, { cell }) {
      if (value === null) return strings.unknown;
      if (value === Infinity) return strings.overMinutes(config.transit.maxMinutes);
      const wait = times?.get(cell)?.waitMinutes ?? 0;
      return wait === 0 ? strings.minutes(value) : strings.briefWait(value, wait);
    },
    footnote({ cell }) {
      const time = times?.get(cell);
      return time ? describeTransfers(time.transfers) : '';
    },
  };
}

const carCriterionId = (destinationId: string) => `${destinationId}-car`;

function carCriterion({ id, name, car }: Destination, carTimes: DestinationCarTimes): Criterion {
  const times = carTimes.times(id);
  return {
    id: carCriterionId(id),
    label: strings.carTo(name),
    brief: strings.briefCar(name),
    settings: car,
    valueAt({ cell }) {
      const seconds = times?.get(cell) ?? null;
      return seconds === null || seconds === Infinity ? seconds : carMinutes(seconds, car);
    },
    describe(value, { cell }) {
      if (value === null) return strings.noCarRoute;
      if (value === Infinity) return strings.overMinutes(config.car.maxMinutes);
      const drive = Math.ceil((times?.get(cell) ?? 0) / 60);
      return value === drive ? strings.minutes(value) : strings.carMinutes(value, drive);
    },
    summarize(value) {
      if (value === null) return strings.unknown;
      return value === Infinity
        ? strings.overMinutes(config.car.maxMinutes)
        : strings.minutes(value);
    },
  };
}

function nearbyCriterion(amenity: Amenity, { nearby }: ScoreSettings): Criterion {
  const service = scoredServices.find((each) => each === amenity);
  const nameOf = ({ services }: Place) =>
    service ? (services[service].name ?? strings.unnamedService) : null;
  return {
    id: amenity,
    label: strings.amenities[amenity],
    brief: strings.briefAmenities[amenity],
    settings: nearby[amenity],
    // Without any in the whole study area, it is too far away.
    valueAt: ({ metres, services }) =>
      (service ? services[service].metres : metres[amenity as Nature]) ?? Infinity,
    describe(value, place) {
      if (value === null || value === Infinity) return strings.noneNearby;
      const walk = strings.walkMetres(value);
      const name = nameOf(place);
      // Within the ideal distance, a nearer one would change nothing.
      const isUnsure =
        amenity === 'daycare' &&
        place.municipality !== config.daycaresKnownIn &&
        value > nearby.daycare.ideal;
      return [
        name === null ? walk : `${walk} (${name})`,
        ...(isUnsure ? [strings.nearerDaycare] : []),
      ].join('; ');
    },
    summarize: (value) =>
      value === null || value === Infinity ? strings.noneNearby : strings.walkMetres(value),
    ...(service ? { footnote: (place: Place) => nameOf(place) ?? '' } : {}),
  };
}

function priceCriterion(
  { price }: ScoreSettings,
  priceAt: ReturnType<typeof priceLookup>,
  { from, to }: ReturnType<typeof priceYears>,
): Criterion {
  const usable = (postalCode: string) => {
    const found = priceAt(postalCode);
    return found && (price.estimate || found.basis === 'area') ? found : null;
  };
  return {
    id: 'price',
    label: `${strings.scorePriceKinds[price.kind]}, ${strings.dwellingTypes[price.type].toLowerCase()}`,
    brief: strings.briefPrice[price.kind],
    settings: price,
    valueAt: ({ postalCode }) => usable(postalCode)?.price ?? null,
    describe(value, { postalCode, municipality }) {
      const found = usable(postalCode);
      if (value === null || !found) return strings.noRecentPrice;
      const text = price.kind === 'sale' ? strings.salePriceValue(value) : strings.rentValue(value);
      switch (found.basis) {
        case 'area':
          return strings.averagePrice(text, from, to);
        case 'types':
          return strings.estimateFromTypes(text);
        case 'municipality':
          return strings.estimateFromMunicipality(text, municipality);
        case 'region':
          return strings.estimateFromRegion(text);
      }
    },
    summarize(value, { postalCode }) {
      const found = usable(postalCode);
      if (value === null || !found) return strings.unknown;
      const text = price.kind === 'sale' ? strings.salePriceValue(value) : strings.briefRent(value);
      return found.basis === 'area' ? text : strings.approximately(text);
    },
  };
}

/** How many homes like this change hands, or are rented, in the postal area. */
function availabilityCriterion(
  { price: { kind }, availability }: ScoreSettings,
  priceAt: ReturnType<typeof priceLookup>,
  { from, to }: ReturnType<typeof priceYears>,
): Criterion {
  const countIn = ({ postalCode }: Place) => priceAt(postalCode)?.count ?? null;
  const years = to - from + 1;
  const sales = (place: Place) => strings.recentSales(countIn(place), from, to);
  return {
    id: 'availability',
    label: strings.availability,
    brief: strings.briefAvailability,
    settings: availability,
    // To one decimal, as shown. What is not on record is none, or too few to publish.
    valueAt(place) {
      const count = countIn(place) ?? 0;
      return kind === 'sale' ? Math.round((10 * count) / years) / 10 : count;
    },
    describe: (value, place) =>
      kind === 'sale'
        ? strings.salesAYearOf(value ?? 0, sales(place))
        : strings.recentTenancies(countIn(place)),
    summarize: (value, place) =>
      kind === 'sale' ? strings.salesAYear(value ?? 0) : strings.briefTenancies(countIn(place)),
    ...(kind === 'sale' ? { footnote: sales } : {}),
  };
}

/** Keeps a flown-to place out from under the panels. */
function padding() {
  const isWide = window.innerWidth >= 900;
  return { top: 0, bottom: 0, left: isWide ? 260 : 0, right: isWide ? 380 : 0 };
}
