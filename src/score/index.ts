import { cellToLatLng, latLngToCell } from 'h3-js';
import {
  Marker,
  type FilterSpecification,
  type GeoJSONSource,
  type Map as MapLibreMap,
} from 'maplibre-gl';
import { attributions, baseMap, coverage, score as config } from '../config';
import { loadProcessed } from '../data';
import type { LonLat } from '../geo';
import type { LayerRegistry } from '../layers/registry';
import { hatching } from '../map/hatching';
import type { PriceData } from '../prices';
import { colorOf, type ColorScale } from '../quantiles';
import type { Readout } from '../readout';
import type { RoutingServer } from '../routing/create';
import type { CarRoutingProvider, RoutingProvider } from '../routing/types';
import { strings } from '../strings';
import { finnishDate, isInRange, nextWeekday, selectableDates } from '../time';
import type { TransitMeta } from '../transit/types';
import { bestPlaces } from './best';
import { carMinutes, DestinationCarTimes } from './carTimes';
import { DestinationTimes } from './destinations';
import { scoreCard } from './card';
import { createScorePanel } from './panel';
import { listSources, type Fetched } from './sources';
import { priceLookup, priceYears, startingLimits, tableFor, typesFor } from './price';
import {
  amenities,
  defaultAvailability,
  defaultCar,
  defaultNearby,
  defaultPrice,
  defaultTransit,
  loadSettings,
  saveSettings,
  type Amenity,
  type Destination,
  type ScoreSettings,
} from './settings';
import type { ScoreCell } from './types';
import {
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
const HIDDEN_WHILE_OPEN = ['prices', 'coverage'];

export async function loadScoreCells(): Promise<ScoreCell[]> {
  const cells = await loadProcessed<ScoreCell[]>('score/cells.json');
  // Data built by an earlier version would make every place look far from everything.
  if (cells.some((cell) => !('forestM' in cell)))
    throw new Error('score/cells.json is from an earlier version');
  return cells;
}

export interface AreaScore {
  readonly isOpen: boolean;
  /** Overlays that are hidden only until the panel closes. */
  readonly suspended: ReadonlySet<string>;
  /** Null outside residential areas, while loading, or with no criterion in use. */
  scoreAt(position: LonLat): ScoredPlace | null;
}

interface Options {
  readonly container: HTMLElement;
  readonly toggle: HTMLButtonElement;
  readonly readout: Readout;
  readonly provider: RoutingProvider;
  /** Null when there is no engine for car times. */
  readonly carProvider: CarRoutingProvider | null;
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
  const { container, toggle, readout, provider, carProvider, feed, prices, cells } = options;
  const today = finnishDate();
  const dates = selectableDates(feed, today);
  /** A chosen day that has passed gives way to the next normal weekday. */
  const arrivalDay = () =>
    settings.date !== null && isInRange(settings.date, dates)
      ? settings.date
      : nextWeekday(dates, today);
  const places = toPlaces(cells, prices);
  const initialPrice = () => defaultPrice(startingLimits('sale', 'flat2', prices));

  let settings: ScoreSettings = {
    date: null,
    destinations: [],
    nearby: defaultNearby(),
    price: initialPrice(),
    availability: defaultAvailability('sale'),
    ...loadSettings(localStorage),
  };
  let criteria: readonly Criterion[] = [];
  let scored: ReadonlyMap<string, ScoredPlace> | null = null;
  let selectedCell: string | null = null;
  let isOpen = false;
  let isAdding = false;
  /** Of the places on the map, for the hover box. */
  let scale: ColorScale | null = null;
  let ascendingScores: readonly number[] = [];
  const suspended = new Set<string>();
  const markers = new Map<string, Marker>();
  const { ownStepMin, hostedStepMin } = config.arrivals;
  const stepMin = options.server.place === 'hosted' ? hostedStepMin : ownStepMin;
  const times = new DestinationTimes(provider, stepMin, () => {
    if (isOpen) refresh();
  });

  const carTimes =
    carProvider &&
    new DestinationCarTimes(
      carProvider,
      places.map(({ cell }) => cell),
      () => {
        if (isOpen) refresh();
      },
    );

  const panel = createScorePanel(container, dates, carTimes !== null, {
    onClose: () => setOpen(false),
    onReset() {
      change({
        date: null,
        destinations: settings.destinations.map((place) => ({
          ...place,
          transit: defaultTransit(),
          car: defaultCar(),
        })),
        nearby: defaultNearby(),
        price: initialPrice(),
        availability: defaultAvailability('sale'),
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
    onPriceChoice(kind, type) {
      // Limits for one kind of price make no sense for another.
      const limits = startingLimits(kind, type, prices);
      const availability =
        kind === settings.price.kind
          ? settings.availability
          : { ...settings.availability, ...config.availability[kind] };
      const price = { ...settings.price, kind, type, ...limits };
      change({ ...settings, price, availability });
      showSettings();
    },
    onRetry: (id, by) => {
      if (by === 'car') carTimes?.retry(id);
      else times.retry(id);
    },
    onBest(cell) {
      const place = scored?.get(cell)?.place;
      if (!place) return;
      select(cell);
      map.flyTo({ center: place.position, zoom: Math.max(map.getZoom(), 13), padding: padding() });
    },
    onDeselect: () => select(null),
  });

  map.addImage(INCOMPLETE, hatching(config.incompleteColor));
  registry.register({
    id: SCORE,
    label: strings.scoreTitle,
    attribution: [
      attributions.corineHomes,
      attributions.openStreetMapShops,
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
    saveSettings(localStorage, settings);
    if (isOpen) refresh();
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
    const waiting = settings.destinations.some(
      ({ id, transit, car }) =>
        (transit.enabled && !times.times(id)) || (carTimes && car.enabled && !carTimes.times(id)),
    );
    // Without travel times every place would wrongly look incomplete.
    scored = waiting ? null : scorePlaces(places, criteria);
    const all = [...(scored?.values() ?? [])];
    scale = scoreScale(all);
    ascendingScores = all
      .flatMap(({ result }) => (result.status === 'scored' ? [result.score] : []))
      .sort((a, b) => a - b);
    map.getSource<GeoJSONSource>(SCORE)?.setData(toShapes(all, scale));
    const ranked = all.flatMap(({ place, result }) =>
      result.status === 'scored' ? [{ ...place, score: result.score }] : [],
    );
    panel.showResults(
      bestPlaces(ranked, config.bestCount, config.bestSpacingMetres).map((place) => ({
        ...place,
        name: place.areaName,
        isEstimate:
          settings.price.enabled && priceAt(settings.price)(place.postalCode)?.basis !== 'area',
      })),
      scale,
      waiting ? strings.scoreWaiting : scored ? null : strings.noCriteria,
      settings.destinations.some(
        ({ transit, car }) => transit.enabled || (carTimes && car.enabled),
      ) || amenities.some((amenity) => settings.nearby[amenity].enabled)
        ? null
        : strings.onlyPrice,
    );
    showSelected();
    readout.hide();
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
    for (const layer of [`${SELECTED}-casing`, SELECTED]) map.setFilter(layer, isCell(cell));
    showSelected();
  }

  function showSelected(): void {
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
    isAdding = adding;
    // The next click sets a place, also on top of a line or stop.
    registry.areClicksPaused = adding;
    map.getCanvasContainer().classList.toggle('picking', adding);
    panel.showAdding(adding);
  }

  function setOpen(open: boolean): void {
    if (open === isOpen) return;
    isOpen = open;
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
      select(null);
      for (const marker of markers.values()) marker.remove();
      const hidden = [...suspended];
      suspended.clear();
      for (const id of hidden) registry.setVisible(id, true);
      readout.hide();
      toggle.focus();
    }
    registry.setVisible(SCORE, open);
    options.onToggle();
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
    if (map.getContainer().querySelector('.maplibregl-popup')) return;
    if (registry.isClickable(event.point)) return;
    const cell = cellAt(position);
    select(scored?.has(cell) ? cell : null);
  });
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
    if (result.status !== 'scored')
      return scoreCard(found, criteria, {
        color: result.status === 'ruled-out' ? config.ruledOutColor : undefined,
        topShare: null,
      });
    return scoreCard(found, criteria, {
      color: scale ? colorOf(result.score, scale) : undefined,
      topShare:
        1 - ascendingScores.findIndex((score) => score >= result.score) / ascendingScores.length,
    });
  });

  showSettings();
  toggle.hidden = false;
  return {
    get isOpen() {
      return isOpen;
    },
    suspended,
    scoreAt,
  };
}

function isCell(cell: string | null): FilterSpecification {
  return ['==', ['get', 'cell'], cell ?? ''];
}

function toPlaces(cells: readonly ScoreCell[], { areas }: PriceData): Place[] {
  const known = new Map(
    areas.features.map(({ properties }) => [properties.postalCode, properties]),
  );
  return cells.map(({ cell, postalCode, greenM, forestM, lakeM, groceryM, groceryName }) => {
    const [lat, lon] = cellToLatLng(cell);
    const { name = '', municipality = '' } = known.get(postalCode) ?? {};
    const areaName = strings.postalArea(postalCode, name, municipality);
    const metres = { green: greenM, forest: forestM, lake: lakeM, grocery: groceryM };
    const position: LonLat = [lon, lat];
    return { cell, position, postalCode, municipality, areaName, metres, groceryName };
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
  };
}

function carCriterion({ id, name, car }: Destination, carTimes: DestinationCarTimes): Criterion {
  const times = carTimes.times(id);
  return {
    id: `${id}-car`,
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
  return {
    id: amenity,
    label: strings.amenities[amenity],
    brief: strings.briefAmenities[amenity],
    settings: nearby[amenity],
    // Without any in the whole study area, it is too far away.
    valueAt: ({ metres }) => metres[amenity] ?? Infinity,
    describe(value, { groceryName }) {
      if (value === null || value === Infinity) return strings.noneNearby;
      const walk = strings.walkMetres(value);
      return amenity === 'grocery' ? `${walk} (${groceryName ?? strings.unnamedShop})` : walk;
    },
    summarize: (value) =>
      value === null || value === Infinity ? strings.noneNearby : strings.walkMetres(value),
    ...(amenity === 'grocery'
      ? { footnote: ({ groceryName }: Place) => groceryName ?? strings.unnamedShop }
      : {}),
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
