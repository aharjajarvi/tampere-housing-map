/**
 * Project-wide configuration. Kept free of browser and Vite APIs so that the
 * data pipeline can import it too; environment overrides live in `env.ts`.
 */
import type { LonLat } from './geo';

/** Municipalities that have Nysse stops, with their official three-digit codes, and their extent. */
export const studyArea = {
  /** West, south, east, north: every Nysse stop with a margin. */
  bounds: [23.17, 61.1, 25.23, 61.91],
  municipalities: [
    { code: '837', name: 'Tampere' },
    { code: '211', name: 'Kangasala' },
    { code: '418', name: 'Lempäälä' },
    { code: '536', name: 'Nokia' },
    { code: '562', name: 'Orivesi' },
    { code: '604', name: 'Pirkkala' },
    { code: '922', name: 'Vesilahti' },
    { code: '980', name: 'Ylöjärvi' },
    { code: '108', name: 'Hämeenkyrö' },
    { code: '291', name: 'Kuhmoinen' },
    { code: '908', name: 'Valkeakoski' },
  ],
} as const;

/** Initial map view: Tampere Keskustori. */
export const defaultView: { center: LonLat; zoom: number } = {
  center: [23.761, 61.4981],
  zoom: 12,
};

/**
 * Walking model used by the coverage computation (spec section 6.3). The first three values are
 * for estimates, where walks along streets are not known.
 */
export const walking = {
  speedMetresPerSec: 1.4,
  /** Multiplier from straight-line distance to an approximate street distance. */
  detourFactor: 1.3,
  /** Longest walk allowed after the last stop. */
  maxEgressSec: 15 * 60,
  /**
   * The same along streets. Longer, as the engine walks slower, about 1.2 m/s, and ways that
   * were estimated at 15 minutes take about 17 at that speed. The pipeline stores no longer walks.
   */
  maxStreetEgressSec: 20 * 60,
  /** No walk of the engine is faster; sets how far around a place to ask. */
  engineMaxMetresPerSec: 1.25,
  /** The engine's own speed, for turning its times into metres. */
  engineMetresPerSec: 1.2,
} as const;

/** Coverage grid and travel-time limits (spec section 6.3, FR-3.2). */
export const coverage = {
  h3Resolution: 9,
  minTravelTimeSec: 5 * 60,
  maxTravelTimeSec: 60 * 60,
  travelTimeStepSec: 5 * 60,
  initialTravelTimeSec: 30 * 60,
  /** Finnish time, on the next weekday. */
  initialDepartureTime: '08:00',
  /**
   * Departures looked at for the typical travel time: this many minutes from the chosen time,
   * or before it for arrivals.
   */
  window: { minutes: 60, stepMin: 5 },
  /** Used when colouring by travel time is off. */
  color: '#f4a952',
  opacity: 0.75,
  /**
   * From the place to the travel-time limit. Runs through several hues, like time2reach's
   * map, and steadily darker, so that it also works for colour-blind readers. The far end
   * is still light enough at the opacity above for place names to stay readable.
   */
  gradient: ['#fff29a', '#fdc65f', '#f68f5b', '#dd6478', '#a9539a', '#6d4da6', '#3b4a94'],
  transferLineColor: '#111',
  /** Smaller areas with their own number of transfers are outlined but not labelled. */
  minLabelledCells: 6,
} as const;

/** Markers of the chosen place and the second one. */
export const originColors = ['#222', '#0b6e78'] as const;

/** The base map, and the layers in its style that overlays are placed around. */
export const baseMap = {
  styleUrl: 'https://tiles.openfreemap.org/styles/positron',
  waterLayerId: 'water',
  /** The lowest layer above all land cover. Roads and labels come after it. */
  firstBuiltLayerId: 'building',
  /** The lowest layer of names, above all roads. */
  firstLabelLayerId: 'waterway_line_label',
} as const;

/** External services. Each one is documented in docs/DATA_SOURCES.md. */
export const services = {
  repository: 'https://github.com/aharjajarvi/tampere-housing-map',
  /** Default only; the app reads the effective value from `env.ts`. */
  defaultRoutingBaseUrl: 'https://api.transitous.org',
  /** Where `routing-engine/compose.yaml` puts the local engine. */
  ownEngineUrl: 'http://127.0.0.1:8080',
  nysseGtfsUrl: 'https://data.itsfactory.fi/journeys/files/gtfs/latest/gtfs_tampere.zip',
  railGtfsUrl: 'https://rata.digitraffic.fi/api/v1/trains/gtfs-passenger.zip',
  tampereGeoserverUrl: 'https://geodata.tampere.fi/geoserver',
  sykeLandCoverWmsUrl: 'https://paikkatiedot.ymparisto.fi/geoserver/inspire_lc/wms',
  sykeLandCoverWcsUrl: 'https://paikkatiedot.ymparisto.fi/geoserver/inspire_lc/wcs',
  statFinApiUrl: 'https://pxdata.stat.fi/PxWeb/api/v1/en',
  statFinClassificationUrl:
    'https://api.stat.fi/classificationservice/open/api/classifications/v2/classifications',
  overpassUrl: 'https://overpass-api.de/api/interpreter',
  /** The national register of sports facilities. */
  lipasUrl: 'https://api.lipas.fi/v2',
  paavoWfsUrl: 'https://geo.stat.fi/geoserver/postialue/wfs',
} as const;

/** Credits shown on the map and stored in the pipeline's manifest, as HTML. */
export const attributions = {
  /** Only for "About": on the map, the base map brings its own. */
  baseMap:
    'Background map: <a href="https://openfreemap.org">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/">OpenMapTiles</a>, © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  nysse:
    'Transit data: <a href="https://data.tampere.fi/data/en_GB/dataset/tampereen-joukkoliikenteen-aikataulut-ja-reitit-gtfs">Nysse</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, converted)',
  rail: 'Trains: <a href="https://www.digitraffic.fi/en/railway-traffic/">Fintraffic / digitraffic.fi</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, converted)',
  tampereParks:
    'Parks: <a href="https://data.tampere.fi/data/en_GB/dataset/tampereen-asemakaavoitettujen-puistojen-ja-suojaviheralueiden-osat">City of Tampere</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, simplified)',
  corine:
    'Land cover: <a href="https://www.avoindata.fi/data/en/dataset/syke-maanpeite-wms">Syke</a> Corine 2024 (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, recoloured)',
  corineShare:
    'Green share: <a href="https://www.avoindata.fi/data/en/dataset/syke-maanpeite-wms">Syke</a> Corine 2024 (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, converted)',
  corineHomes:
    'Homes, green areas, forests and lakes: <a href="https://www.avoindata.fi/data/en/dataset/syke-maanpeite-wms">Syke</a> Corine 2024 (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, converted)',
  tampereServices:
    'Daycares and schools: City of Tampere, <a href="https://data.tampere.fi/data/en_GB/dataset/tampereen-paivakodit">daycares</a> and <a href="https://data.tampere.fi/data/en_GB/dataset/tampereen-koulut">schools</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, converted)',
  openStreetMapServices:
    'Services: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  lipas:
    'Sports facilities: <a href="https://www.lipas.fi/">Lipas.fi</a>, University of Jyväskylä (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, converted)',
  statFin:
    'Housing prices and postal areas: <a href="https://stat.fi/en/statistics/ashi">Statistics Finland</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, converted)',
  tampereLandCover: 'Green cover: City of Tampere, land cover 2025',
  /** Transitous asks for its link, and a way to contact the app's maker, in a visible place. */
  transitous:
    'Routing: <a href="https://transitous.org/sources/">Transitous</a> | <a href="https://github.com/aharjajarvi/tampere-housing-map">Source code and contact</a>',
  ownRouting:
    'Routing: own <a href="https://github.com/motis-project/motis">MOTIS</a> server with timetables from <a href="https://data.tampere.fi/data/en_GB/dataset/tampereen-joukkoliikenteen-aikataulut-ja-reitit-gtfs">Nysse</a> and <a href="https://www.digitraffic.fi/en/railway-traffic/">Fintraffic</a> (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>), streets © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  openStreetMapRoads:
    'Car and bike times: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
} as const;

/** Parts of the day in a stop's timetable, by hour. Together they make up the whole day. */
export const dayParts = [
  { id: 'morning', hours: [[6, 9]] },
  { id: 'day', hours: [[9, 15]] },
  { id: 'afternoon', hours: [[15, 18]] },
  { id: 'evening', hours: [[18, 23]] },
  {
    id: 'night',
    hours: [
      [0, 6],
      [23, 24],
    ],
  },
] as const;

/** Hours in which a stop's longest gap between departures is looked for. */
export const longestGapHours = [6, 22] as const;

export const transitStyle = {
  modeColors: { tram: '#da2128', bus: '#1a4a8f', train: '#7b2d8b' },
  /** Used while another line is selected. */
  dimmedModeColors: { tram: '#f0c9cb', bus: '#ccd5e3', train: '#dfcbe3' },
  /** Stops, other than train stations, appear from this zoom level (FR-2.2). */
  stopMinZoom: 13,
} as const;

/** The city's land-cover layer, vegetation only. */
export const greenCover = {
  layer: 'maanpeite:maanpeite_2025_viherpinta',
  /** West, south, east, north: the layer's extent, so nothing is requested outside. */
  bounds: [23.5416, 61.4228, 24.0249, 61.5789],
  /** The server needs half a minute or more per tile below this level. */
  minTileZoom: 13,
  maxTileZoom: 18,
  /** Colours are the server's own style. */
  classes: [
    { color: '#acef6e', label: 'low' },
    { color: '#78d27e', label: 'trees2' },
    { color: '#44b64c', label: 'trees4' },
    { color: '#2f8732', label: 'trees10' },
    { color: '#31642e', label: 'trees15' },
    { color: '#31462a', label: 'trees20' },
  ],
} as const;

/** Corine Land Cover 2024 for the whole study area. */
export const landCover = {
  layer: 'LC.LandCoverRaster.2024',
  bounds: studyArea.bounds,
  /** Finer tiles would only repeat the data's 20 m squares. */
  maxTileZoom: 14,
  /** Source colours come from the server's legend; other classes are not shown. */
  categories: [
    {
      label: 'forest',
      color: '#2f8f3e',
      // Broad-leaved, coniferous, mixed, sparsely wooded.
      sourceColors: ['#7ffe00', '#00a500', '#00be00', '#a5e500'],
    },
    {
      label: 'recreation',
      color: '#19b3a0',
      // Parks; then sports, golf and holiday homes, which share one colour.
      sourceColors: ['#fea5fe', '#fee5fe'],
    },
    {
      label: 'open',
      color: '#a3c96b',
      // Meadow, heath, sparse vegetation, inland marsh, open bog.
      sourceColors: ['#cbe54c', '#cdcd66', '#cbfecb', '#a5a5fe', '#f0f0f0'],
    },
    {
      label: 'farmland',
      color: '#e6d98a',
      // Fields, orchards, pasture, unsupported farmland, wooded pasture.
      sourceColors: ['#f5fea7', '#f1a500', '#f1f143', '#e6cc4d', '#f2cca6'],
    },
  ],
} as const;

/** Housing prices by postal code area. */
export const prices = {
  /**
   * Lightest for the lowest prices. Runs through several hues, and steadily darker,
   * so that neighbouring classes stay apart, also for colour-blind readers. Keeps
   * clear of the orange used for travel times.
   */
  colors: ['#fbf2a0', '#b2dfa0', '#5cbfc0', '#2a8fc6', '#2a58ab', '#0f1a5e'],
  opacity: 0.9,
  noDataColor: '#8a8a94',
  borderColor: '#5f6b7a',
  trendColor: '#2a58ab',
  /** Class limits are rounded to these: euros per square metre, and the same a month. */
  saleBreakStep: 50,
  rentBreakStep: 0.5,
  /** Square metres accepted for calculating totals. */
  maxSizeM2: 1000,
} as const;

/** The area score (spec section 6.7). Starting values can be changed in the app. */
export const score = {
  /** Hexagons with less of their surface under homes are left out. */
  minResidentialShare: 0.05,
  maxDestinations: 4,
  /** Smaller patches do not count, in square metres. */
  minGreenM2: 20_000,
  minForestM2: 200_000,
  minLakeM2: 50_000,
  weights: { min: 1, max: 5 },
  /** Minutes. A MOTIS server accepts no more than `maxMinutes` by default. */
  transit: { ideal: 15, unacceptable: 45, weight: 3, maxMinutes: 90 },
  /**
   * Minutes, but for the traffic allowance. Allowances are guesses for the user to
   * adjust: the engine knows neither rush hours nor parking.
   */
  car: {
    ideal: 10,
    unacceptable: 30,
    weight: 3,
    trafficPercent: 20,
    parkingMinutes: 3,
    /** Longest drive or ride asked for, before allowances. The engine's config.yml must allow it. */
    maxMinutes: 90,
  },
  /** Minutes. The engine cycles at 15 km/h, uphill too. */
  bike: { ideal: 15, unacceptable: 40, weight: 3, maxMinutes: 90 },
  maxTrafficPercent: 200,
  maxParkingMinutes: 30,
  /** Metres of walking. Green is near almost everywhere, so its limits are the tightest. */
  green: { ideal: 100, unacceptable: 500, weight: 1 },
  forest: { ideal: 300, unacceptable: 1500, weight: 2 },
  lake: { ideal: 300, unacceptable: 2000, weight: 1 },
  grocery: { ideal: 400, unacceptable: 1500, weight: 2 },
  school: { ideal: 500, unacceptable: 2000, weight: 2 },
  daycare: { ideal: 400, unacceptable: 1500, weight: 2 },
  /** Few and seldom needed, so further away is fine. */
  health: { ideal: 1000, unacceptable: 5000, weight: 1 },
  pharmacy: { ideal: 500, unacceptable: 2500, weight: 1 },
  beach: { ideal: 500, unacceptable: 3000, weight: 1 },
  swimmingHall: { ideal: 1000, unacceptable: 4000, weight: 1 },
  winterSwimming: { ideal: 1000, unacceptable: 4000, weight: 1 },
  outdoorGym: { ideal: 400, unacceptable: 2000, weight: 1 },
  jogging: { ideal: 300, unacceptable: 2000, weight: 1 },
  skiing: { ideal: 300, unacceptable: 2000, weight: 1 },
  /**
   * The same in minutes, once cycling or driving there counts too. They fit cycling: by car nearly
   * everything is close.
   */
  nearbyMinutes: {
    green: { ideal: 2, unacceptable: 8 },
    forest: { ideal: 3, unacceptable: 15 },
    lake: { ideal: 3, unacceptable: 20 },
    grocery: { ideal: 3, unacceptable: 15 },
    school: { ideal: 5, unacceptable: 20 },
    daycare: { ideal: 3, unacceptable: 15 },
    health: { ideal: 10, unacceptable: 30 },
    pharmacy: { ideal: 5, unacceptable: 20 },
    beach: { ideal: 5, unacceptable: 25 },
    swimmingHall: { ideal: 10, unacceptable: 30 },
    winterSwimming: { ideal: 10, unacceptable: 30 },
    outdoorGym: { ideal: 5, unacceptable: 20 },
    jogging: { ideal: 3, unacceptable: 20 },
    skiing: { ideal: 3, unacceptable: 20 },
  },
  /** Longest way to something nearby, in minutes with allowances. Beyond it there are no points. */
  maxNearbyMinutes: 90,
  /** Where the list of areas can be limited to. OpenStreetMap lacks many daycares elsewhere. */
  city: 'Tampere',
  /**
   * More is better: sales a year, or tenancies. Counts of tenancies under 20 are withheld.
   */
  availability: {
    sale: { ideal: 20, unacceptable: 3 },
    rent: { ideal: 100, unacceptable: 20 },
    weight: 1,
  },
  initialArrivalTime: '08:00',
  /**
   * The best trip that arrives within this many minutes before the chosen time counts. It is
   * found by asking for arrivals `step` minutes apart, so it can look up to a step longer
   * than it is. The hosted service gets fewer requests; nine minutes, unlike ten, does not
   * keep hitting the same point between departures every 10 or 20 minutes.
   */
  arrivals: {
    windowMin: 60,
    ownStepMin: 3,
    hostedStepMin: 9,
    /** A trip this much longer than the best one is as good when it arrives later. */
    toleranceMin: 3,
  },
  /** Price limits start at these shares of the postal areas, cheapest first. */
  price: { idealQuantile: 0.1, unacceptableQuantile: 0.9, weight: 3 },
  /** Prices are averaged over this many years, counting the newest of the table as the first. */
  priceYears: 3,
  bestCount: 10,
  /** Darkest for the best. Apart from the colours of prices and travel times. */
  colors: ['#fbe3f0', '#f3b0d6', '#df73b4', '#b83a90', '#80196f', '#43083f'],
  /** Parts of the places below each colour's limit: the best few stand out. */
  colorShares: [0.4, 0.65, 0.8, 0.9, 0.97],
  ruledOutColor: '#9a9a9a',
  incompleteColor: '#8a8a94',
  markerColor: '#80196f',
  /** Walks of a trip; rides have the colour of their mode. */
  walkColor: '#333',
  /** Apart from those of buses, trams and trains, and from the score's. */
  carColor: '#f08c00',
  bikeColor: '#0a8f8f',
  /** What the timetable's lines keep of their opacity while places are compared. */
  comparedLines: 0.75,
  /** What they keep while a trip is drawn. It adds up where many run. */
  fadedLines: 0.07,
  /** A trip that takes this many minutes more than its scored time is remarked on. */
  tripToleranceMin: 3,
  /** Trips can be this much longer than the longest scored time, as walks are estimates there. */
  tripExtraMin: 30,
  /** How long the pointer rests on a place before its trips are previewed. */
  tripPreviewDelayMs: 200,
  opacity: 0.85,
} as const;

/** Green share of each hexagon. Lower limits of the classes, in per cent. */
export const greenShare = {
  classes: [
    { from: 0, color: '#f3efdf' },
    { from: 20, color: '#cfe3b4' },
    { from: 40, color: '#97c98a' },
    { from: 60, color: '#4fa067' },
    { from: 80, color: '#1c6b45' },
  ],
  opacity: 0.75,
} as const;

/** Shops, daycares, schools and health services on the map. */
export const serviceStyle = {
  /** Places appear from this zoom level, that of the first view. */
  minZoom: 12,
  /** Apart from the lines' colours. The icons differ too. */
  colors: {
    grocery: '#c2570c',
    daycare: '#8a6d00',
    school: '#00695c',
    college: '#455a64',
    health: '#b3261e',
    pharmacy: '#2e7d32',
  },
} as const;

/** Beaches, swimming halls, outdoor gyms and tracks on the map. */
export const sportStyle = {
  minZoom: 12,
  /** Long enough to be seen from further away. */
  tracksMinZoom: 10,
  colors: {
    beach: '#00838f',
    swimmingHall: '#1565c0',
    winterSwimming: '#5c6bc0',
    outdoorGym: '#6d4c41',
    jogging: '#8a5a12',
    skiing: '#0091b3',
  },
} as const;

export const parks = { color: '#2e8b57' } as const;
