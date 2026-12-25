/** All user-facing text, so that a Finnish version can be added later. */
export const strings = {
  layerPanelTitle: 'Layers',
  noLayers: 'No layers yet.',
  opacityLabel: (layer: string) => `${layer} opacity`,
  baseMapFailed: 'The base map could not be loaded. Check your connection and reload the page.',

  originTitle: 'Chosen place',
  noOrigin: 'Click an empty spot on the map, or a stop, to choose one.',
  originAt: (lat: string, lon: string) => `${lat}, ${lon}. Drag the marker to move it.`,
  originMarker: 'Chosen place',
  clearOrigin: 'Remove',
  startHere: 'Choose this stop',

  coverageTitle: 'Travel time',
  coverageLayer: 'Reachable area',
  maxTravelTime: 'At most',
  minutes: (minutes: number) => `${minutes} min`,
  showBands: 'Colour by travel time',
  band: (from: number, to: number) => `${from}–${to} min`,
  direction: 'Direction',
  departAt: 'Leave the place at',
  arriveBy: 'Arrive at the place by',
  date: 'Date',
  time: 'Time',
  onFoot: (minutes: string) => `${minutes} on foot`,
  byTransit: (minutes: string, transfers: number) =>
    `${minutes}, ${transfers === 0 ? 'no transfers' : transfers === 1 ? '1 transfer' : `${transfers} transfers`}`,
  invalidDeparture: (from: string, to: string) =>
    `Choose a time, and a date from ${from} to ${to}.`,
  coverageLoading: 'Calculating travel times…',
  coverageFailed: 'Travel times could not be loaded from the routing service.',
  retry: 'Try again',

  landCover: 'Nature and farmland (region)',
  landCoverCategories: {
    forest: 'Forest',
    recreation: 'Parks, sports, cottages',
    open: 'Meadow and wetland',
    farmland: 'Farmland',
  },
  greenCover: 'Green cover (Tampere, zoom in)',
  greenClasses: {
    low: 'Low plants',
    trees2: 'Trees 2–4 m',
    trees4: 'Trees 4–10 m',
    trees10: 'Trees 10–15 m',
    trees15: 'Trees 15–20 m',
    trees20: 'Trees 20+ m',
  },
  parks: 'Parks',
  unnamedPark: 'Unnamed green area',
  /** By the city's Finnish use class. Others are shown as they are. */
  parkClasses: {
    'YLEISET VIHERALUEET': 'Public green area',
    SUOJAVIHERALUEET: 'Buffer green area',
    SUOJELUALUEET: 'Protected area',
    LIIKUNTAVIHERALUEET: 'Sports area',
    ERITYISALUEET: 'Special area',
    'MUUT VIHERALUEET': 'Other green area',
  } as Readonly<Record<string, string>>,
  area: (squareMetres: number) =>
    squareMetres >= 10_000
      ? `${(squareMetres / 10_000).toFixed(1)} ha`
      : `${Math.round(squareMetres)} m²`,
  parksFailed: 'Park data could not be loaded. Run "npm run data", then reload the page.',

  transitTitle: 'Public transport',
  transitLines: 'Lines',
  transitStops: 'Stops (zoom in to see)',
  modes: { tram: 'Tram', bus: 'Bus', train: 'Train' },
  lineNumbersLabel: 'Only these lines',
  lineNumbersPlaceholder: 'for example 1, 3, 8A',
  unknownLines: (numbers: string) => `No such line: ${numbers}`,
  selectedLine: (number: string, name: string) => `Line ${number}: ${name}`,
  clearSelection: 'Clear selection',
  linesHere: 'Lines here',
  stopDetails: (code: string, zone: string) => `Stop ${code}, zone ${zone}`,
  noLinesAtStop: 'No lines in the current timetable.',
  feedValidity: (from: string, to: string) => `Timetable valid ${from} to ${to}.`,
  feedNotCurrent: 'It does not cover today; run "npm run data" to update it.',
  transitFailed: 'Transit data could not be loaded. Run "npm run data", then reload the page.',
};
