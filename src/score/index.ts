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
import { element } from '../dom';
import type { LonLat } from '../geo';
import { colorLegend } from '../layers/legend';
import type { LayerRegistry } from '../layers/registry';
import { hatching, hatchingCss } from '../map/hatching';
import { closePopup, isClosingPopup } from '../map/popup';
import type { PriceData } from '../prices';
import { colorOf, type ColorScale } from '../quantiles';
import type { Readout } from '../readout';
import type { RoutingServer } from '../routing/create';
import type { PlaceSearch } from '../routing/placeSearch';
import {
  vehicles,
  type RoutingProvider,
  type StreetProvider,
  type TripProvider,
  type Vehicle,
} from '../routing/types';
import { isNarrow, watchSheets, type SheetHeight } from '../sheet';
import { Shelf } from '../shelf';
import { strings } from '../strings';
import { createSwitcher } from '../switcher';
import {
  clockBefore,
  finnishDate,
  finnishTimeToInstant,
  isInRange,
  nextWeekday,
  selectableDates,
} from '../time';
import type { TransitMeta } from '../transit/types';
import { createUndo, type Undo } from '../undo';
import { bestAreas } from './best';
import { nearbyCriterion } from './nearby';
import { carMinutes, DestinationStreetTimes } from './streetTimes';
import { DestinationTimes } from './destinations';
import { LINES } from '../transit/overlays';
import { describeShare, scoreCard } from './card';
import { homeCriteria, nearestPlace, typeForRooms, type HomePrice } from './homes';
import { createScorePanel, type ResultTab, type SelectedPlace, type SummaryPart } from './panel';
import type { CriterionSettings, Score } from './scoring';
import { listSources, type Fetched, type SourceInfo } from './sources';
import { unsettlingCriteria } from './stability';
import { priceLookup, priceYears, startingLimits, tableFor, typesFor } from './price';
import {
  amenities,
  defaultAvailability,
  defaultNearby,
  defaultPrice,
  newDestination,
  parseSettings,
  startingTravel,
  type CriterionId,
  type Destination,
  type PriceKind,
  type ScoreSettings,
} from './settings';
import { scoredServices, type ScoreCell } from './types';
import { withWalks, type NearbyWalks } from './walks';
import type { DwellingType } from '../prices/types';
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
  type TripState,
} from './trips';
import {
  assess,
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

/** With `hasWalks`, walks follow streets where `npm run engine` has worked them out. */
export async function loadScoreCells(hasWalks: boolean): Promise<{
  readonly cells: readonly ScoreCell[];
  readonly isAlongStreets: boolean;
  /** Whether ways by bike and car are known too. */
  readonly hasRides: boolean;
}> {
  const walks = hasWalks
    ? loadProcessed<NearbyWalks>('score/walks.json').catch((error: unknown) => {
        console.warn(error);
        return null;
      })
    : null;
  const cells = await loadProcessed<ScoreCell[]>('score/cells.json');
  // Data built by an earlier version would make every place look far from everything.
  const [first] = cells;
  if (!first || scoredServices.some((type) => !(type in (first.services ?? {}))))
    throw new Error('score/cells.json is from an earlier version');
  const known = await walks;
  return {
    cells: known ? withWalks(cells, known) : cells,
    isAlongStreets: known !== null,
    hasRides: known?.rides !== undefined,
  };
}

export interface AreaScore {
  readonly isOpen: boolean;
  /** Overlays that are hidden only until the panel closes. */
  readonly suspended: ReadonlySet<string>;
  /** Null outside residential areas, while loading, or with no criterion in use. */
  scoreAt(position: LonLat): ScoredPlace | null;
  /** Where the results show homes. */
  readonly homes: HTMLElement;
  readonly undo: Undo;
  /** Whether scores have to wait for travel times. */
  readonly isWaiting: boolean;
  /** Whether prices are for buying or renting. */
  readonly priceKind: PriceKind;
  setPriceKind(kind: PriceKind): void;
  readonly hasDestinations: boolean;
  /** Remembers what prices are for, with their limits. Call what it returns to bring them back. */
  keepPriceKind(): () => void;
  showTab(tab: ResultTab): void;
  /** How many homes are saved, for the title of their tab. */
  showHomeCount(count: number): void;
  /** Time to the first destination, for example "39 min to Work"; null without one. */
  firstTrip(home: ScoredPlace, criteria: readonly Criterion[]): string | null;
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
  /** Hands the next click on the map to `onPick`, and tells what it is for meanwhile. */
  pick(text: string, onPick: (position: LonLat) => void): void;
  /** Stops waiting for a click. */
  stopPicking(): void;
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
  /** Null when there is no engine for times by bike and car. */
  readonly streetProviders: Readonly<Record<Vehicle, StreetProvider>> | null;
  /** Null when there is no engine for single trips. */
  readonly tripProvider: TripProvider | null;
  /** Null when addresses would have to be sent to someone else. */
  readonly search: PlaceSearch | null;
  /** The panel that this one takes the place of. */
  readonly menu: HTMLElement;
  /** Where the two get their times from. */
  readonly server: RoutingServer;
  readonly carServer: RoutingServer | null;
  /** When the data files were downloaded, if known. */
  readonly fetched: Fetched;
  /** Told again when something changes, such as an engine that stops answering. */
  readonly onSources: (sources: readonly SourceInfo[]) => void;
  readonly feed: TransitMeta;
  readonly prices: PriceData;
  readonly cells: readonly ScoreCell[];
  /** Whether their walks follow streets, and are not estimates. */
  readonly isAlongStreets: boolean;
  /** Whether ways by bike and car to what is nearby are known too. */
  readonly hasRides: boolean;
  /** The panel opened or closed. */
  readonly onToggle: () => void;
}

/** Scores residential hexagons by the user's own criteria. The map's style must have loaded. */
export function addScore(map: MapLibreMap, registry: LayerRegistry, options: Options): AreaScore {
  const { container, toggle, readout, provider, streetProviders, tripProvider, menu } = options;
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
  const undo = createUndo(document.body);
  const profileSwitcher = createSwitcher({
    shelf: profiles,
    kind: 'profiles',
    parse,
    start: (current) => current,
    onSwitch() {
      settings = profiles.active.content;
      undo.clear();
      stopPicking();
      showSettings();
      if (isOpen) refresh();
    },
  });

  let settings: ScoreSettings = profiles.active.content;
  let criteria: readonly Criterion[] = [];
  let scored: ReadonlyMap<string, ScoredPlace> | null = null;
  let selectedCell: string | null = null;
  let isOpen = false;
  let isWaiting = true;
  let onPick: ((position: LonLat) => void) | null = null;
  /** For the visit only: areas elsewhere are not forgotten for good. */
  let isOnlyTampere = true;
  let best: readonly RankedPlace[] = [];
  /** Whether each of the best areas stays one, by cell. */
  let verdicts: ReadonlyMap<string, { text: string; note: string | null }> = new Map();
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

  const streetTimesBy = (vehicle: Vehicle, from: StreetProvider) =>
    new DestinationStreetTimes(
      vehicle,
      from,
      places.map(({ cell }) => cell),
      () => {
        if (isOpen) refresh();
      },
    );
  const streetTimes = streetProviders && {
    bike: streetTimesBy('bike', streetProviders.bike),
    car: streetTimesBy('car', streetProviders.car),
  };

  const knownTrips: TripCache = new Map();
  const ask = askEngines(tripProvider, streetProviders);
  const hasTrips = tripProvider !== null || streetProviders !== null;
  const selectedTrips = hasTrips ? new TripLoader(ask, knownTrips, showTrips) : null;
  const previewedTrips = hasTrips ? new TripLoader(ask, knownTrips, drawTrips) : null;
  let previewTimer: ReturnType<typeof setTimeout> | undefined;
  /** The place whose trips are previewed, or about to be. */
  let previewed: string | null = null;

  const legend = element('div', 'maplibregl-ctrl score-legend');
  legend.hidden = true;
  // Above the credits, which can take several lines.
  map.addControl({ onAdd: () => legend, onRemove: () => legend.remove() }, 'bottom-right');
  const panel = createScorePanel(
    container,
    {
      onClose: () => setOpen(false),
      onReset() {
        const before = settings;
        change({
          ...startingSettings(),
          destinations: settings.destinations.map((place) => ({ ...place, ...startingTravel() })),
          ...(settings.isWithoutDestination ? { isWithoutDestination: true } : {}),
        });
        showSettings();
        undo.offer(strings.wasReset, () => {
          change(before);
          showSettings();
        });
      },
      onAddDestination(name, position) {
        // From the first question too, as its limits and what else matters come next.
        panel.showCriteria(addDestination(name, position).id);
      },
      onPickDestination() {
        pick(strings.clickDestination, (position) => {
          const destination = addDestination(
            strings.newDestination(settings.destinations.length + 1),
            position,
          );
          panel.nameDestination(destination.id);
        });
      },
      onWithoutDestination() {
        change({ ...settings, isWithoutDestination: true });
        panel.focus();
      },
      onOnlyTampere(isOnly) {
        isOnlyTampere = isOnly;
        showBest();
      },
      onDate: (date) => change({ ...settings, date }),
      onRemove(id) {
        const index = settings.destinations.findIndex((destination) => destination.id === id);
        const removed = settings.destinations[index];
        if (!removed) return;
        change({ ...settings, destinations: settings.destinations.filter((d) => d !== removed) });
        showSettings();
        panel.focus();
        undo.offer(strings.wasRemoved(removed.name), () => {
          if (settings.destinations.length >= config.maxDestinations) return;
          change({ ...settings, destinations: settings.destinations.toSpliced(index, 0, removed) });
          showSettings();
        });
      },
      onDestination(id, next) {
        changeDestination(id, next);
        // The focus is about to move on to another field, which must still be there.
        if (next.name !== undefined) setTimeout(showSettings);
      },
      onTransit(id, next) {
        const destination = settings.destinations.find((candidate) => candidate.id === id);
        if (destination) changeDestination(id, { transit: { ...destination.transit, ...next } });
      },
      onBike(id, next) {
        const destination = settings.destinations.find((candidate) => candidate.id === id);
        if (destination) changeDestination(id, { bike: { ...destination.bike, ...next } });
      },
      onCar(id, next) {
        const destination = settings.destinations.find((candidate) => candidate.id === id);
        if (destination) changeDestination(id, { car: { ...destination.car, ...next } });
      },
      onNearby(amenity, next) {
        const { nearby } = settings;
        change({ ...settings, nearby: { ...nearby, [amenity]: { ...nearby[amenity], ...next } } });
        // Other ways can have other limits.
        if (next.by) showSettings();
      },
      onSwitch(id, enabled) {
        switchCriterion(id, enabled);
        if (enabled) return;
        const { price } = settings;
        const name =
          id === 'price'
            ? strings.briefPrice[price.kind]
            : id === 'availability'
              ? strings.availability
              : strings.briefAmenities[id];
        undo.offer(strings.wasRemoved(name), () => switchCriterion(id, true));
      },
      onAvailability: (next) =>
        change({ ...settings, availability: { ...settings.availability, ...next } }),
      onPrice: (next) => change({ ...settings, price: { ...settings.price, ...next } }),
      onTravel: (id, { transit, bike, car }) => {
        const destination = settings.destinations.find((candidate) => candidate.id === id);
        if (!destination) return;
        changeDestination(id, {
          transit: { ...destination.transit, enabled: transit },
          bike: { ...destination.bike, enabled: bike },
          car: { ...destination.car, enabled: car },
        });
        showSettings();
      },
      onPriceChoice: choosePrice,
      onArea: showArea,
      onDeselect: () => select(null),
      onRetryTrips: () => selectedTrips?.retry(),
      onRetryAll() {
        for (const { id } of settings.destinations) {
          if (times.status(id) === 'failed') times.retry(id);
          for (const each of Object.values(streetTimes ?? {}))
            if (each.status(id) === 'failed') each.retry(id);
        }
      },
      onSheet: bringSelectedIntoView,
    },
    {
      dates,
      hasStreetTimes: streetTimes !== null,
      hasRides: options.hasRides,
      isAlongStreets: options.isAlongStreets,
      search: options.search,
      homes,
      profiles: profileSwitcher.createChoice(),
      warning: profileSwitcher.warning,
    },
  );
  document.body.append(profileSwitcher.dialog);
  watchSheets([container, menu]);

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
      .concat(streetProviders?.car.attribution ?? [])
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

  function switchCriterion(id: CriterionId, enabled: boolean): void {
    const { nearby, price, availability } = settings;
    if (id === 'price') change({ ...settings, price: { ...price, enabled } });
    else if (id === 'availability')
      change({ ...settings, availability: { ...availability, enabled } });
    else change({ ...settings, nearby: { ...nearby, [id]: { ...nearby[id], enabled } } });
    showSettings();
  }

  function addDestination(name: string, position: LonLat): Destination {
    const destination = newDestination(name, position);
    change({ ...settings, destinations: [...settings.destinations, destination] });
    showSettings();
    // The button or field used is gone.
    if (!container.contains(document.activeElement)) panel.focus();
    return destination;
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
      ...vehicles.flatMap((vehicle) => streetTripFrom(origin, cell, destination, vehicle)),
    ]);
  }

  function streetTripFrom(
    origin: LonLat,
    cell: string,
    { id, name, position, ...ways }: Destination,
    by: Vehicle,
  ): TripRequest[] {
    const seconds = (ways[by].enabled ? streetTimes?.[by].times(id)?.get(cell) : null) ?? null;
    if (seconds === null || seconds === Infinity) return [];
    const query = { origin, destination: position, maxMinutes: config[by].maxMinutes };
    return [{ by, id: streetCriterionId(id, by), name, query }];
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
    const origin = selectedPosition();
    // A home can stand just outside the hexagon it is scored by.
    const cell = origin && nearestPlace(cellAt(origin), placesByCell)?.cell;
    selectedTrips?.show(origin && cell !== undefined ? tripsFrom(origin, cell) : []);
    showTrips();
  }

  function showTrips(): void {
    const trips = selectedTrips?.trips ?? [];
    panel.showTrips(
      trips.map(({ request, state }) => describeTrip(request, state)),
      new Map(trips.flatMap(({ request, state }) => tripNote(request, state))),
      trips.some(({ state }) => state.status === 'failed'),
    );
    drawTrips();
  }

  function drawTrips(): void {
    const lines = toLines(selectedTrips?.trips ?? [], previewedTrips?.trips);
    map.getSource<GeoJSONSource>(TRIPS)?.setData(lines);
    // Trips have the colours of the lines, and would not stand out among them.
    const compared = isOpen ? config.comparedLines : 1;
    registry.setFaded(LINES, lines.features.length > 0 ? config.fadedLines : compared);
    // The box tells more now, and may cover them.
    readout.refresh();
  }

  /** What is known of the trips from exactly this place, by criterion. */
  function tripNotes(origin: LonLat): Map<string, string> {
    const known = [...(previewedTrips?.trips ?? []), ...(selectedTrips?.trips ?? [])];
    return new Map(
      known.flatMap(({ request, state }) =>
        request.query.origin.join() === origin.join() ? tripNote(request, state) : [],
      ),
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

  function selectedPosition(): LonLat | undefined {
    if (home) return home.details.position;
    return selectedCell === null ? undefined : placesByCell.get(selectedCell)?.position;
  }

  /** Moves the map only when the panel or the window's edge covers what is selected. */
  function bringSelectedIntoView(): void {
    const position = isOpen ? selectedPosition() : undefined;
    if (!position) return;
    const { x, y } = map.project(position);
    const { clientWidth, clientHeight } = map.getContainer();
    const { left, bottom } = padding();
    const EDGE = 24;
    const isCovered =
      x < left + EDGE || x > clientWidth - EDGE || y < EDGE || y > clientHeight - bottom - EDGE;
    if (isCovered) map.easeTo({ center: position, padding: padding() });
  }

  /** Keeps a flown-to place out from under the panel. */
  function padding() {
    const none = { top: 0, bottom: 0, left: 0, right: 0 };
    if (isNarrow())
      // With hardly any map left, there is no way to clear the sheet.
      return { ...none, bottom: Math.min(container.offsetHeight, window.innerHeight * 0.6) };
    return { ...none, left: container.offsetLeft + container.offsetWidth };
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
    panel.showSummary(summarize(settings, streetTimes !== null));
    showStatuses();
  }

  function showStatuses(): void {
    for (const { id } of settings.destinations) {
      const status = times.status(id);
      panel.showStatus(id, 'transit', status);
      if (streetTimes)
        for (const by of vehicles) panel.showStatus(id, by, streetTimes[by].status(id));
    }
    const isFailing = settings.destinations.some(({ id }) => times.status(id) === 'failed');
    const areStreetsFailing = settings.destinations.some(({ id }) =>
      vehicles.some((by) => streetTimes?.[by].status(id) === 'failed'),
    );
    panel.showProblem(
      isFailing ? strings.coverageFailed : areStreetsFailing ? strings.streetsFailed : null,
    );
    const sources = listSources({
      server: options.server,
      carServer: options.carServer,
      isFailing,
      isCarFailing: areStreetsFailing,
      feed,
      fetched: options.fetched,
      priceKind: settings.price.kind,
      priceTable: tableFor(settings.price.kind, prices),
    });
    panel.showSources(sources);
    options.onSources(sources);
  }

  /** Recalculates everything that depends on the settings and travel times. */
  function refresh(): void {
    previewFrom(null, null);
    times.update(settings.destinations, arrivalDay());
    for (const each of Object.values(streetTimes ?? {})) each.update(settings.destinations);
    showMarkers();
    showStatuses();
    criteria = [
      ...settings.destinations.flatMap((destination) => [
        transitCriterion(destination, times),
        ...(streetTimes
          ? vehicles.map((by) => streetCriterion(destination, by, streetTimes[by]))
          : []),
      ]),
      ...amenities.map((amenity) =>
        nearbyCriterion(amenity, settings.nearby[amenity], options.hasRides),
      ),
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
      ({ id, transit, ...ways }) =>
        (transit.enabled && !times.times(id)) ||
        (streetTimes && vehicles.some((by) => ways[by].enabled && !streetTimes[by].times(id))),
    );
    // Without travel times every place would wrongly look incomplete.
    scored = isWaiting ? null : scorePlaces(places, criteria);
    const all = [...(scored?.values() ?? [])];
    scale = scoreScale(all);
    ascendingScores = all
      .flatMap(({ result }) => (result.status === 'scored' ? [result.score] : []))
      .sort((a, b) => a - b);
    map.getSource<GeoJSONSource>(SCORE)?.setData(toShapes(all, scale));
    legend.replaceChildren(scoreLegend(scale));
    showBest();
    showSelected();
    readout.hide();
    notify();
  }

  /** The best areas, and whether they stay so. */
  function showBest(): void {
    const ranked: readonly RankedPlace[] = [...(scored?.values() ?? [])].flatMap(
      ({ place, result }) =>
        result.status === 'scored' && (!isOnlyTampere || place.municipality === config.city)
          ? [{ ...place, score: result.score, result }]
          : [],
    );
    best = bestAreas(ranked, config.bestCount);
    verdicts = new Map();
    const { nearby, price, destinations } = settings;
    panel.showQuestion(destinations.length === 0 && !settings.isWithoutDestination);
    const tellsApart =
      destinations.some(
        ({ transit, bike, car }) =>
          transit.enabled || (streetTimes && (bike.enabled || car.enabled)),
      ) || amenities.some((amenity) => nearby[amenity].enabled);
    panel.showAreas({
      rows: best.map(({ cell, score, ...place }) => ({
        cell,
        score,
        name: place.areaName,
        color: scale ? colorOf(score, scale) : undefined,
        facts: [
          firstTrip({ place: { ...place, cell }, result: place.result }, criteria),
          ...(price.enabled ? [valueOf('price', { ...place, cell })] : []),
        ]
          .filter((text) => text !== null)
          .join(' · '),
      })),
      isOnlyTampere,
      message: isWaiting ? strings.scoreWaiting : scored ? null : strings.noCriteria,
      hint: tellsApart ? null : strings.onlyPrice,
    });
    // After the map is drawn, and not for every step of a slider on the move.
    clearTimeout(stabilityTimer);
    stabilityTimer = setTimeout(() => {
      const unsettling = unsettlingCriteria(ranked, best, criteria, config.bestCount);
      if (unsettling) verdicts = new Map([...unsettling].map(describeStability));
      if (selectedCell !== null) showDetails();
    }, STABILITY_DELAY_MS);
  }

  function valueOf(id: string, place: Place): string | null {
    const criterion = criteria.find((each) => each.id === id);
    return criterion ? criterion.summarize(criterion.valueAt(place), place) : null;
  }

  function firstTrip({ place, result }: ScoredPlace, by: readonly Criterion[]): string | null {
    const [first] = settings.destinations;
    if (!first) return null;
    const ids = [first.id, ...vehicles.map((by) => streetCriterionId(first.id, by))];
    const part = result.parts.find(({ id }) => ids.includes(id));
    const criterion = by.find(({ id }) => id === part?.id);
    return part && criterion
      ? strings.timeTo(criterion.summarize(part.value, place), first.name)
      : null;
  }

  function describeStability([cell, ids]: [string, readonly string[]]) {
    const names = criteria.flatMap(({ id, brief }) => (ids.includes(id) ? [brief] : []));
    const verdict =
      names.length === 0
        ? { text: strings.steady, note: null }
        : { text: strings.dependsOn(names), note: strings.stabilityNote };
    return [cell, verdict] as const;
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

  function outline(cell: string | null): void {
    selectedCell = cell;
    for (const layer of [`${SELECTED}-casing`, SELECTED]) map.setFilter(layer, isCell(cell));
  }

  function select(cell: string | null): void {
    outline(cell);
    previewFrom(null, null);
    showHome(null);
    bringSelectedIntoView();
  }

  function showArea(cell: string): void {
    const place = placesByCell.get(cell);
    if (!place) return;
    select(cell);
    flyTo(place.position);
  }

  function showHome(details: SelectedPlace | null, onReplaced: () => void = () => undefined): void {
    const previous = home;
    home = null;
    // The same caller may only be updating what it shows.
    if (previous && previous.onReplaced !== onReplaced) previous.onReplaced();
    if (details) {
      if (selectedCell !== null) outline(null);
      home = { details, onReplaced };
    }
    showSelected();
    // Not whenever its score changes.
    if (details && details.key !== previous?.details.key) bringSelectedIntoView();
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
    const place = selectedCell === null ? undefined : placesByCell.get(selectedCell);
    if (!place) {
      panel.showSelected(null);
      return;
    }
    const found = scored?.get(place.cell) ?? null;
    const at = best.findIndex(({ cell }) => cell === place.cell);
    const verdict = verdicts.get(place.cell);
    const topShare = found?.result.status === 'scored' ? topShareOf(found.result.score) : null;
    panel.showSelected({
      key: place.cell,
      title: place.areaName,
      facts: at >= 0 ? strings.bestSpot : '',
      scored: found,
      criteria,
      position: place.position,
      ...(found ? { color: colorOfResult(found) } : {}),
      ...(found ? {} : { problem: isWaiting ? strings.scoreWaiting : strings.noCriteria }),
      ...(verdict !== undefined
        ? { standing: verdict }
        : topShare !== null
          ? { standing: { text: describeShare(topShare), note: null } }
          : {}),
      ...(at >= 0
        ? {
            step: {
              at: at + 1,
              of: best.length,
              go(by) {
                const next = best[(at + by + best.length) % best.length];
                if (next) showArea(next.cell);
              },
            },
          }
        : {}),
    });
  }

  function colorOfResult({ result }: ScoredPlace): string | undefined {
    if (result.status === 'ruled-out') return config.ruledOutColor;
    return result.status === 'scored' && scale ? colorOf(result.score, scale) : undefined;
  }

  /** Share of places at least as good. */
  function topShareOf(own: number): number {
    return 1 - ascendingScores.findIndex((score) => score >= own) / ascendingScores.length;
  }

  /** On phones the sheet makes way for the map meanwhile. */
  let heightBefore: SheetHeight | null = null;
  function pick(text: string, use: (position: LonLat) => void): void {
    stopPicking();
    onPick = use;
    heightBefore = panel.sheet.height;
    panel.sheet.set('strip');
    panel.showPicking(text, stopPicking);
    showPicking();
  }

  function stopPicking(): void {
    if (!onPick) return;
    onPick = null;
    if (heightBefore) panel.sheet.set(heightBefore);
    heightBefore = null;
    panel.showPicking(null);
    showPicking();
  }

  function showPicking(): void {
    const isPicking = onPick !== null;
    // The next click sets a place, also on top of a line or stop.
    registry.areClicksPaused = isPicking;
    map.getCanvasContainer().classList.toggle('picking', isPicking);
  }

  function setOpen(open: boolean): void {
    if (open === isOpen) return;
    isOpen = open;
    previewFrom(null, null);
    // It belongs to the view being left.
    closePopup();
    container.hidden = !open;
    document.body.classList.toggle('score-open', open);
    legend.hidden = !open;
    // Keeps the hover box out from under the panel.
    readout.menu = open ? container : menu;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) {
      for (const id of HIDDEN_WHILE_OPEN) {
        if (!registry.isVisible(id)) continue;
        registry.setVisible(id, false);
        suspended.add(id);
      }
      refresh();
      panel.focus();
    } else {
      stopPicking();
      select(null);
      panel.showResults();
      undo.clear();
      for (const marker of markers.values()) marker.remove();
      const hidden = [...suspended];
      suspended.clear();
      for (const id of hidden) registry.setVisible(id, true);
      readout.hide();
      drawTrips();
      toggle.focus();
    }
    registry.setVisible(SCORE, open);
    if (hasTrips) {
      const credits = [tripProvider?.attribution, streetProviders?.car.attribution];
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
    if (onPick) {
      const use = onPick;
      // Other handlers of this same click must still see that clicks are paused.
      setTimeout(() => {
        // It may have asked for another click.
        if (onPick === use) stopPicking();
      });
      use(position);
      return;
    }
    if (isClosingPopup(map.getContainer())) return;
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
      !onPick &&
      cell !== selectedCell &&
      !(target instanceof Element && target.closest('.maplibregl-marker'));
    const place = isFree ? scored?.get(cell)?.place : undefined;
    previewFrom(place?.position ?? null, place?.cell ?? null);
  });
  for (const event of ['mouseout', 'movestart'] as const)
    map.on(event, () => previewFrom(null, null));

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented || !isOpen) return;
    // An open box closes by itself.
    if (document.querySelector('dialog[open]')) return;
    if (onPick) stopPicking();
    else if (panel.view === 'details') select(null);
    else if (panel.view === 'criteria') panel.showResults();
  });
  toggle.addEventListener('click', () => setOpen(!isOpen));

  const scoreAt = (position: LonLat) => scored?.get(cellAt(position)) ?? null;
  readout.add(({ lngLat }) => {
    if (!isOpen) return null;
    const found = scoreAt(lngLat.wrap().toArray());
    if (!found) return null;
    const { result } = found;
    const trips = tripNotes(found.place.position);
    const topShare = result.status === 'scored' ? topShareOf(result.score) : null;
    return scoreCard(found, criteria, { color: colorOfResult(found), topShare }, { trips });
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
    undo,
    get isWaiting() {
      return isWaiting;
    },
    get priceKind() {
      return settings.price.kind;
    },
    get hasDestinations() {
      return settings.destinations.length > 0;
    },
    keepPriceKind() {
      const { price, availability } = settings;
      return () => {
        if (settings.price.kind === price.kind) return;
        change({ ...settings, price, availability });
        showSettings();
      };
    },
    showTab: panel.showTab,
    showHomeCount: panel.showHomeCount,
    firstTrip,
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
    colorOf: ({ scored: own }) => colorOfResult(own),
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
      const { left, bottom } = padding();
      // The map keeps the padding of the last flight, and adds it to what is given here.
      const kept = map.getPadding();
      const free = {
        top: 40,
        bottom: bottom + (bottom > 0 ? 40 : 80) - (kept.bottom ?? 0),
        left: left + 60 - (kept.left ?? 0),
        right: 60,
      };
      map.fitBounds(bounds, { padding: free, maxZoom: 14 });
    },
    pick,
    stopPicking,
    onChange: (listener) => listeners.push(listener),
  };
}

/** A place with a score. */
type RankedPlace = Place & { readonly score: number; readonly result: Score };

function isCell(cell: string | null): FilterSpecification {
  return ['==', ['get', 'cell'], cell ?? ''];
}

function toPlaces(cells: readonly ScoreCell[], { areas }: PriceData): Place[] {
  const known = new Map(
    areas.features.map(({ properties }) => [properties.postalCode, properties]),
  );
  return cells.map(({ cell, postalCode, greenM, forestM, lakeM, services, rides }) => {
    const [lat, lon] = cellToLatLng(cell);
    const { name = '', municipality = '' } = known.get(postalCode) ?? {};
    const areaName = strings.postalArea(postalCode, name, municipality);
    const metres = { green: greenM, forest: forestM, lake: lakeM };
    const position: LonLat = [lon, lat];
    const place = { cell, position, postalCode, municipality, areaName, metres, services };
    return rides ? { ...place, rides } : place;
  });
}

function transitCriterion(
  { id, name, time: arrival, transit }: Destination,
  destinationTimes: DestinationTimes,
): Criterion {
  const times = destinationTimes.times(id);
  return {
    id,
    brief: strings.briefTransit(name),
    settings: transit,
    // Beyond the longest trip the routing engine is asked for, the time is only known to be long.
    // Whole minutes, as shown, so that anyone can work out the points.
    valueAt: ({ cell }) => {
      if (!times) return null;
      const time = times.get(cell);
      return time ? Math.ceil(time.seconds / 60) : Infinity;
    },
    summarize(value) {
      if (value === null) return strings.unknown;
      return value === Infinity
        ? strings.overMinutes(config.transit.maxMinutes)
        : strings.minutes(value);
    },
    footnote({ cell }, trip) {
      const time = times?.get(cell);
      if (!time) return '';
      // The wait at the destination is not part of the trip.
      const end = clockBefore(arrival, time.waitMinutes);
      const start = clockBefore(end, Math.ceil(time.seconds / 60));
      return [strings.fromTo(start, end), trip ?? describeTransfers(time.transfers)].join(', ');
    },
  };
}

const streetCriterionId = (destinationId: string, by: Vehicle) => `${destinationId}-${by}`;

function streetCriterion(
  { id, name, bike, car }: Destination,
  by: Vehicle,
  streetTimes: DestinationStreetTimes,
): Criterion {
  const times = streetTimes.times(id);
  return {
    id: streetCriterionId(id, by),
    brief: strings.briefVehicle[by](name),
    settings: by === 'car' ? car : bike,
    valueAt({ cell }) {
      const seconds = times?.get(cell) ?? null;
      if (seconds === null || seconds === Infinity) return seconds;
      return by === 'car' ? carMinutes(seconds, car) : Math.ceil(seconds / 60);
    },
    remark(value, { cell }) {
      if (value === null) return strings.noStreet;
      const drive = Math.ceil((times?.get(cell) ?? 0) / 60);
      return value === Infinity || value === drive ? '' : strings.driveOnly(drive);
    },
    summarize(value) {
      if (value === null) return strings.unknown;
      return value === Infinity
        ? strings.overMinutes(config[by].maxMinutes)
        : strings.minutes(value);
    },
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
    brief: strings.briefPrice[price.kind],
    settings: price,
    valueAt: ({ postalCode }) => usable(postalCode)?.price ?? null,
    remark(value, { postalCode, municipality }) {
      const found = usable(postalCode);
      if (value === null || !found) return strings.noRecentPrice;
      switch (found.basis) {
        case 'area':
          return strings.averageOf(from, to);
        case 'types':
          return strings.estimatedFrom.types;
        case 'municipality':
          return strings.estimatedFrom.municipality(municipality);
        case 'region':
          return strings.estimatedFrom.region;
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
    brief: strings.briefAvailability,
    settings: availability,
    // To one decimal, as shown. What is not on record is none, or too few to publish.
    valueAt(place) {
      const count = countIn(place) ?? 0;
      return kind === 'sale' ? Math.round((10 * count) / years) / 10 : count;
    },
    summarize: (value, place) =>
      kind === 'sale' ? strings.salesAYear(value ?? 0) : strings.briefTenancies(countIn(place)),
    ...(kind === 'sale' ? { footnote: sales } : {}),
  };
}

/** What to put beside a travel time, once the trip behind it is known. */
function tripNote(request: TripRequest, state: TripState): (readonly [string, string])[] {
  const text = summarizeTrip(state);
  return text === null ? [] : [[request.id, text]];
}

/** What counts, in a few words each. */
function summarize(settings: ScoreSettings, hasStreetTimes: boolean): SummaryPart[] {
  const { destinations, nearby, price, availability } = settings;
  const limit = (name: string, { ruleOut, unacceptable }: CriterionSettings) =>
    strings.limitOf(name, unacceptable, ruleOut);
  return [
    ...destinations.flatMap(({ id, name, transit, ...ways }) => [
      ...(transit.enabled ? [{ id, text: limit(name, transit) }] : []),
      ...vehicles.flatMap((by) =>
        ways[by].enabled && hasStreetTimes
          ? [{ id, text: limit(strings.byVehicle[by](name), ways[by]) }]
          : [],
      ),
    ]),
    ...amenities.flatMap((id) =>
      nearby[id].enabled ? [{ id, text: strings.briefAmenities[id] }] : [],
    ),
    ...(price.enabled ? [{ id: 'price', text: strings.briefPrice[price.kind] }] : []),
    ...(availability.enabled ? [{ id: 'availability', text: strings.availability }] : []),
  ];
}

function scoreLegend(scale: ColorScale | null): HTMLElement {
  const { opacity, ruledOutColor } = config;
  const { breaks, colors } = scale ?? { breaks: [], colors: [] };
  return colorLegend([
    ...colors.map((color, index) => {
      const from = breaks[index - 1];
      const to = breaks[index];
      const label =
        from === undefined
          ? to === undefined
            ? strings.allScores
            : strings.priceBelow(String(to))
          : `${from}–${to ?? 100}`;
      return { color, opacity, label };
    }),
    { color: ruledOutColor, opacity, label: strings.scoreRuledOut },
    { color: hatchingCss(config.incompleteColor), label: strings.scoreIncomplete },
  ]);
}
