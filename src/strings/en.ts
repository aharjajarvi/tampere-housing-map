/** All user-facing text in English. `fi.ts` has the same in Finnish. */
export const en = {
  appTitle: 'Tampere housing map',
  language: 'Language',
  browserLanguage: (name: string) => `As in the browser (${name})`,
  languageNotSaved: 'The browser did not save the choice, so the language stays.',
  about: 'About',
  timetablesUntil: (date: string) => `Timetables until ${date}`,
  regionOnly: 'Streets and addresses cover the Tampere region only.',
  dataTitle: 'Where the data is',
  credits: 'Sources and licences',
  sourceCode: 'Source code',
  releases: 'Versions',
  /** Names that MapLibre gives to its own controls. */
  mapControls: {
    'AttributionControl.ToggleAttribution': 'Toggle attribution',
    'Map.Title': 'Map',
    'Marker.Title': 'Map marker',
    'NavigationControl.ResetBearing': 'Drag to rotate map, click to reset north',
    'NavigationControl.ZoomIn': 'Zoom in',
    'NavigationControl.ZoomOut': 'Zoom out',
    'Popup.Close': 'Close popup',
  },

  layerPanelTitle: 'Layers',
  noLayers: 'No layers yet.',
  layerOptions: 'Options',
  optionsOf: (layer: string) => `Options for ${layer}`,
  opacity: 'Opacity',
  opacityLabel: (layer: string) => `${layer} opacity`,
  baseMapFailed: 'The base map could not be loaded. Check your connection and reload the page.',

  noOrigin: 'Click an empty spot on the map, or a stop, to choose a place.',
  originAt: (lat: string, lon: string) => `${lat}, ${lon}`,
  originMarker: 'Chosen place. Drag to move it.',
  originNumber: (number: number) => `Place ${number}. Drag to move it.`,
  clearOrigin: 'Remove',
  clearOriginNumber: (number: number) => `Remove place ${number}`,
  addSecondOrigin: 'Add a second place',
  cancelSecondOrigin: 'Cancel',
  pickSecondOrigin: 'Click the map to choose the second place.',
  bothOrigins:
    'Shaded: within the limit of both places, by the longer of the two travel times. A click on the map moves place 1.',
  startHere: 'Choose this stop',

  coverageTitle: 'Travel time',
  coverageLayer: 'Reachable area',
  maxTravelTime: 'At most',
  minutes: (minutes: number) => `${minutes} min`,
  showBands: 'Colour by travel time',
  gradientLabel: (max: number) => `Colour scale from 0 to ${max} minutes`,
  showTransfers: 'Outline by number of transfers',
  transfersNote: 'Lines: the number of transfers changes. Areas are labelled with it.',
  typical: 'Typical time over an hour',
  typicalNote: (from: string, to: string, count: number, arriveBy: boolean) =>
    `The middle one of ${count} times, ${arriveBy ? 'arriving' : 'leaving'} between ${from} and ${to}, so that one lucky or unlucky minute does not decide.`,
  typicalUnavailable: 'This needs a routing engine of your own; see README.md.',
  direction: 'Direction',
  departAt: 'Leave the place at',
  arriveBy: 'Arrive at the place by',
  date: 'Date',
  time: 'Time',
  onFoot: (minutes: string) => `${minutes} on foot`,
  byTransit: (minutes: string, transfers: string) => `${minutes}, ${transfers}`,
  transfers: (count: number) =>
    count === 0 ? 'no transfers' : count === 1 ? '1 transfer' : `${count} transfers`,
  invalidDeparture: (from: string, to: string) =>
    `Choose a time, and a date from ${from} to ${to}.`,
  coverageLoading: 'Calculating travel times…',
  coverageSource: (host: string, isHosted: boolean) =>
    isHosted
      ? `Travel times: online from ${host}`
      : `Travel times: your own routing engine (${host})`,
  walksEstimated:
    'Walks are estimated from straight lines. Run "npm run engine" for walks along streets.',
  nothingReachable: 'Nothing is within an hour of both places.',
  timeFrom: (number: number, time: string) => `Place ${number}: ${time}`,
  beyondMaximum: (minutes: number) => `over ${minutes} min`,
  coverageFailed:
    'Travel times could not be loaded. If routing runs on your own computer, check that the engine is started.',
  retry: 'Try again',

  timetable: 'Timetable',
  timetableOf: (stop: string, code: string) => `${stop} (${code})`,
  timetableNote:
    'All departures from midnight to midnight. Intervals are averages over the hours given: “10 min” means a departure every 10 minutes, “2 ×” two departures in all.',
  stationNote: 'Local trains M and R only, in every direction.',
  timetableLoading: 'Loading the timetable…',
  timetableFailed: 'The timetable could not be loaded. Run "npm run data", then try again.',
  unusualDay: (weekday: string, count: number, usual: number) =>
    `Not a usual ${weekday}: ${count} departures, most often ${usual}.`,
  noDepartures: 'No departures on this day.',
  noLineChosen: 'Choose at least one line.',
  previousDay: 'Previous day',
  nextDay: 'Next day',
  closeTimetable: 'Close timetable',
  invalidTimetableDate: (from: string, to: string) => `Choose a date from ${from} to ${to}.`,
  timetableColumns: {
    line: 'Line',
    to: 'To',
    first: 'First',
    last: 'Last',
    count: 'Departures',
    longestGap: (from: number, to: number) => `Longest gap ${from}–${to}`,
  },
  dayParts: {
    morning: 'Morning',
    day: 'Day',
    afternoon: 'Afternoon',
    evening: 'Evening',
    night: 'Night',
  },
  hours: (from: number, to: number) => `${from}–${to}`,
  chosenTogether: 'Chosen lines together',
  showLine: (line: string, to: string) => `Show line ${line} to ${to}`,
  timesADay: (count: number) => `${count} ×`,
  gap: (minutes: number) =>
    minutes < 90 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`,
  hour: 'Hour',
  perHour: 'Number',
  departureTimes: 'Minutes past the hour, with the line',
  departureTitle: (time: string, line: string, to: string) => `${time}, line ${line} to ${to}`,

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
  greenShare: 'Green share by hexagon (region)',
  greenShareClass: (from: number, to: number) => `${from}–${to} %`,
  greenShareNote:
    'Part of the land that is forest, park, meadow or bog. Not counted: fields, and gardens in housing areas.',
  greenShareAt: (percent: number) => `${percent} % green`,
  greenShareFailed:
    'The green share could not be loaded. Run "npm run data", then reload the page.',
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

  services: 'Services (zoom in to see)',
  serviceTypes: {
    grocery: 'Grocery shops',
    daycare: 'Daycares',
    school: 'Comprehensive schools',
    college: 'Upper secondary and other schools',
    health: 'Health centres and hospitals',
    pharmacy: 'Pharmacies',
  },
  /** Of a single place. */
  serviceType: {
    grocery: 'Grocery shop',
    daycare: 'Daycare',
    school: 'Comprehensive school',
    college: 'Upper secondary or other school',
    health: 'Health centre or hospital',
    pharmacy: 'Pharmacy',
  },
  servicesNote:
    "Outside Tampere some places are missing, daycares above all. Private clinics are not shown. The nearest school is not always a child's own.",
  schoolGrades: (grades: string) => `grades ${grades}`,
  eveningCare: 'evening or shift care',
  website: 'Website',
  chooseService: 'Choose this place',
  servicesFailed: 'Services could not be loaded. Run "npm run data", then reload the page.',

  sports: 'Sports and swimming (zoom in to see)',
  sportTypes: {
    beach: 'Beaches',
    swimmingHall: 'Swimming halls',
    winterSwimming: 'Winter swimming',
    outdoorGym: 'Outdoor gyms',
    jogging: 'Jogging tracks',
    skiing: 'Ski tracks',
  },
  /** Of a single place. */
  sportType: {
    beach: 'Public beach',
    swimmingHall: 'Swimming hall',
    winterSwimming: 'Winter swimming',
    outdoorGym: 'Outdoor gym',
    jogging: 'Jogging track',
    skiing: 'Ski track',
  },
  facilities: { toilet: 'toilet', changingRoom: 'changing room', sauna: 'sauna' },
  trackLength: (km: number) => `${km.toLocaleString('en-GB')} km`,
  allLit: 'lit',
  trackLit: (km: number) => `lit ${km.toLocaleString('en-GB')} km`,
  sportsNote:
    'From the national register, which municipalities keep up themselves. Ski tracks are shown whether or not there is snow. Winter swimming can be for members, or cost money.',
  sportsFailed: 'Sports facilities could not be loaded. Run "npm run data", then reload the page.',

  prices: 'Housing prices',
  priceMeasure: 'Price shown',
  dwellingType: 'Dwelling type',
  pricePeriod: 'Period',
  salePrice: 'Sale price, €/m²',
  dwellingTypes: {
    flat1: 'One-room flats',
    flat2: 'Two-room flats',
    flat3: 'Flats, three rooms or more',
    terraced: 'Terraced houses',
  },
  period: (period: string) => period.replace('Q', ' Q'),
  salePriceValue: (price: number) => `${price.toLocaleString('en-GB')} €/m²`,
  saleCount: (count: number) => (count === 1 ? '1 sale' : `${count.toLocaleString('en-GB')} sales`),
  currentRent: 'Rent, €/m² a month',
  currentRentNote:
    'Average of running tenancies without subsidy. Published only for three areas of Tampere, each made of several postal codes.',
  archivedRent: (last: string) => `Postal-code rent to ${last}`,
  archivedRentNote: (last: string) =>
    `Average of running tenancies without subsidy, €/m² a month. Archived: nothing newer than ${last} will be added.`,
  rentValue: (rent: number) => `${rent.toFixed(2)} €/m² a month`,
  tenancyCount: (count: number) =>
    count === 1 ? '1 tenancy' : `${count.toLocaleString('en-GB')} tenancies`,
  dwellingSize: 'Size, m²',
  dwellingSizeHint: 'for a total price',
  saleTotal: (price: number, sizeM2: number) =>
    `About ${(Math.round((price * sizeM2) / 1000) * 1000).toLocaleString('en-GB')} € for ${sizeM2} m²`,
  rentTotal: (rent: number, sizeM2: number) =>
    `About ${(Math.round((rent * sizeM2) / 10) * 10).toLocaleString('en-GB')} € a month for ${sizeM2} m²`,
  priceWithheld: 'Price withheld',
  noPrice: 'No data',
  noPriceLegend: 'No data',
  priceBelow: (price: string) => `Under ${price}`,
  priceFrom: (price: string) => `${price} or more`,
  postalArea: (code: string, name: string, municipality: string) =>
    `${code} ${name}${municipality ? `, ${municipality}` : ''}`,
  trendNoPlace: 'Choose a place on the map to see the price history of its area here.',
  trendNoPrices: 'No prices have been published for this choice.',
  trendLabel: (type: string, measure: string) => `Line chart: ${type}, ${measure}`,
  trendTitle: 'Price history',
  trendTable: 'Show as a table',
  pricesFailed: 'Price data could not be loaded. Run "npm run data", then reload the page.',

  undo: 'Undo',
  undone: 'Undone.',
  wasRemoved: (name: string) => `Removed: ${name}`,
  wasChanged: (name: string) => `Changed: ${name}`,
  wasReset: 'Starting values are back.',
  allRemoved: 'All homes removed.',
  close: 'Close',
  done: 'Done',
  remove: 'Remove',
  andMore: (action: string) => `${action}…`,
  renamed: 'Renamed.',
  backTo: (view: string) => `‹ ${view}`,
  map: 'Map',
  results: 'Results',
  editCriteria: 'Edit',
  homesTab: (count: number) => (count === 0 ? 'My homes' : `My homes (${count})`),
  areasTab: 'Areas',
  onlyTampere: 'Only in Tampere',
  allLeftOut: 'Every area is left out. Loosen a limit under Edit.',
  firstQuestion: 'Where do you go often?',
  firstQuestionNote:
    'Work, school or a friend. Places are ranked by how easily you get there. You can add more afterwards, and choose what else matters.',
  goWithout: 'Go on without one',
  searchLabel: 'Address or place',
  searchPlaceholder: 'At least three letters',
  clickInstead: 'Click the map instead',
  chooseOnMap: 'Choose on the map',
  searchFailed: 'The address search does not answer. Start your routing engine, or click the map.',
  nothingFound: 'Nothing was found in the region.',
  stopKind: 'stop',
  limitOf: (name: string, minutes: number, isLimit: boolean) =>
    `${name} ${isLimit ? '≤' : '~'} ${minutes} min`,
  byVehicle: {
    bike: (name: string) => `${name} by bike`,
    car: (name: string) => `${name} by car`,
  },
  timeTo: (time: string, name: string) => `${time} to ${name}`,
  previousPlace: 'Previous',
  nextPlace: 'Next',
  placeOf: (at: number, of: number) => `${at} of ${of}`,
  whyScore: 'Why this score',
  route: 'Route',
  bestSpot: 'The best spot in this postal area.',
  fromTo: (start: string, end: string) => `${start}–${end}`,
  driveOnly: (minutes: number) => `${minutes} min drive without traffic`,
  averageOf: (from: number, to: number) => `average ${from}–${to}`,
  estimatedFrom: {
    types: 'estimate from other dwelling types in the area',
    municipality: (name: string) => `rough estimate from all of ${name}`,
    region: 'rough estimate from the whole region',
  },
  criteriaNote: 'The map changes as you choose.',
  little: 'Little',
  much: 'A lot',
  nearby: 'Nearby',
  home: 'Home',
  addNearby: 'Add something nearby…',
  limitNames: (isHigherBetter: boolean) =>
    isHigherBetter
      ? { ideal: 'Full points from', unacceptable: 'No points up to' }
      : { ideal: 'Full points up to', unacceptable: 'No points from' },
  leaveOut: (limit: string, isHigherBetter: boolean) =>
    `Leave out places ${isHigherBetter ? 'under' : 'over'} ${limit}`,
  atMost: (limit: string, isHigherBetter: boolean) =>
    `${isHigherBetter ? 'At least' : 'At most'} ${limit}`,
  bestWithin: (limit: string, isHigherBetter: boolean) =>
    `Best ${isHigherBetter ? 'from' : 'within'} ${limit}`,
  transitBy: (time: string) => `Public transport, by ${time}.`,
  travelLimits: {
    transit: (limits: string, weight: number) => `Transit: ${limits}, weight ${weight}`,
    bike: (limits: string, weight: number) => `Bike: ${limits}, weight ${weight}`,
    car: (limits: string, weight: number) => `Car: ${limits}, weight ${weight}`,
  },
  sheetHeight: (height: string) => `Height of the panel: ${height}. Tap or drag to change.`,
  sheetHeights: { strip: 'low', half: 'half', full: 'full' },
  addHomes: 'Add homes',
  typeInTable: 'Type in the table',
  importNote: 'Homes are saved only in this browser.',
  noHomes: 'No homes yet',
  noHomesHint: 'Copy a page of ads and paste it here, or type in an address.',
  noneFits: 'No home fits the filter.',
  filterButton: (count: number) => (count === 0 ? 'Filter' : `Filter (${count})`),
  pasteAds: 'Paste ads',
  showHome: 'Show',
  showHomeAt: (address: string) => `Show ${address} on the map`,
  lookingUp: 'looking up the address…',
  noScore: 'No score yet: see what is missing above.',
  cellOf: (field: string, address: string) => `${field}: ${address || 'new home'}`,
  columnSets: { name: 'Columns', facts: 'Edit facts', distances: 'Compare distances' },
  tableHints: {
    facts:
      'Click a cell and type. Enter goes down, Tab goes right, and Esc brings back what was there. The score and €/m² follow. Click a title to sort.',
    distances: 'Times and walks are worked out from the address. Click a title to sort.',
  },
  fieldHints: {
    address: 'Street 1, District',
    floor: '2/5',
    layout: '2h + k + s',
    url: 'https://',
  },
  problems: {
    needed: 'A home needs an address.',
    number: 'Write a number above zero, such as 57,5 or 1200, with at most two decimals.',
    floor: 'Write the floor, or the floor and how many there are, such as 2/5.',
    year: 'Write a year with four digits.',
    free: 'Write a date such as 1.2.2027, or "now".',
    url: 'A link starts with https://',
  },
  homeFields: {
    address: 'Address',
    kind: 'Sale or rent',
    price: 'Price, €',
    rent: 'Rent, € a month',
    area: 'Size, m²',
    rooms: 'Rooms',
    layout: 'Layout',
    floor: 'Floor',
    type: 'Type',
    year: 'Built',
    free: 'Free',
    url: 'Link to the ad',
  },

  findPlaces: 'Find places',
  scoreTitle: 'Find places',
  scoreFailed:
    'Data for finding places is missing or out of date. Run "npm run data", then reload the page.',
  destinations: 'Where you go often',
  addDestination: 'Add destination',
  clickDestination: 'Click the map where you want to go.',
  arrivalNote:
    'Public transport times are for the best trip that gets you there within the hour before your arrival time on this day. The wait after it does not affect the score.',
  timetableDate: 'Timetable of',
  invalidDate: (from: string, to: string) =>
    `Choose a date from ${from} to ${to}. The last valid one stays in use.`,
  maxDestinations: (count: number) => `At most ${count} destinations.`,
  newDestination: (number: number) => `Destination ${number}`,
  destinationName: 'Name',
  arrivalTime: (name: string) => `Arrive at ${name} by`,
  removeDestination: (name: string) => `Remove ${name}`,
  criteria: 'What matters',
  transitTo: (name: string) => `Public transport to ${name}`,
  travelTo: (name: string) => `Travel to ${name} by`,
  travelByLabel: 'Travel by',
  travelBy: {
    transit: 'Public transport',
    walk: 'On foot',
    bike: 'Bike',
    car: 'Car',
    none: 'Not counted',
  },
  countedApart: 'Each one you choose counts by itself, with its own weight.',
  quickestCounts: 'When you choose several, the quickest one counts at each place, in minutes.',
  hillsNote: 'Cycling is at 15 km/h. Hills are not taken into account.',
  needsEngineFor: (ways: string) => `${ways} needs your own routing engine: see README.md.`,
  needsWays:
    'Bike and car need your own routing engine. Run "npm run engine", then reload the page.',
  arriveAt: 'Arrive by',
  vehicleTo: {
    bike: (name: string) => `Bike to ${name}`,
    car: (name: string) => `Car to ${name}`,
  },
  carUnavailable:
    'Not set up. Times by car and bike need a routing engine of your own: see README.md.',
  streetsLoading: { bike: 'Loading bike times…', car: 'Loading car times…' },
  streetsFailed:
    'The routing engine for times by car and bike does not answer. Start it, or travel by something else.',
  unreachableBy: {
    bike: 'No homes are within reach by bike, or there is no street near the marker.',
    car: 'No homes are within reach by car, or there is no road near the marker.',
  },
  noStreet: 'no road found nearby',
  trafficPercent: 'Traffic, extra %',
  parkingMinutes: 'Parking, min',
  amenities: {
    green: 'Park or other green area',
    forest: 'Forest (20 ha or more)',
    lake: 'Lake',
    grocery: 'Grocery shop',
    school: 'Comprehensive school',
    daycare: 'Daycare',
    health: 'Health centre or hospital',
    pharmacy: 'Pharmacy',
    beach: 'Public beach',
    swimmingHall: 'Swimming hall',
    winterSwimming: 'Winter swimming place',
    outdoorGym: 'Outdoor gym',
    jogging: 'Jogging track',
    skiing: 'Ski track',
  },
  amenityNotes: {
    school: "The nearest one, whatever its grades. It is not always the child's own.",
    daycare:
      'Outside Tampere many daycares are missing from the data, so places there can get too few points.',
    winterSwimming: 'Some are for members, or cost money.',
    jogging: 'To the nearest point of the track.',
    skiing: 'To the nearest point of the track, whether or not there is snow.',
  },
  nearerDaycare: 'a nearer one may be missing from the data',
  addCriterion: 'Add criterion…',
  removeCriterion: (criterion: string) => `Remove: ${criterion}`,
  criterionGroups: { nature: 'Nature', services: 'Services', sports: 'Sports', housing: 'Homes' },
  streetWalkNote:
    'Ways follow streets and paths, from the middle of each hexagon. The shortest walks, and those with no known way, are estimated from straight lines.',
  walkNote:
    'Walks are estimated from straight lines. Around roads, railways and water they can be longer.',
  metresUnit: 'm',
  walkMetres: (metres: number) => `${metres.toLocaleString('en-GB')} m`,
  minutesBy: {
    walk: (minutes: number) => `${minutes} min on foot`,
    bike: (minutes: number) => `${minutes} min by bike`,
    car: (minutes: number) => `${minutes} min by car`,
  },
  noneNearby: 'none in the region',
  unnamedService: 'no name in the data',
  toGet: { sale: 'To buy', rent: 'To rent' },
  availability: 'Availability',
  availabilityUnit: { sale: 'sales a year', rent: 'tenancies' },
  availabilityNote: {
    sale: 'Homes of this type sold in the postal area in recent years, not those for sale now. Detached houses are not known.',
    rent: 'Rented homes of this type in the postal area, not those free now. Under 20 are not published and count as none.',
  },
  salesAYear: (perYear: number) => `${perYear.toLocaleString('en-GB')} sold a year`,
  priceUnit: (kind: 'sale' | 'rent'): string => (kind === 'sale' ? '€/m²' : '€/m² a month'),
  minutesUnit: 'min',
  weightOf: (criterion: string) => `Weight of: ${criterion}`,
  invalidLimits: (isHigherBetter: boolean) =>
    `The second value must be ${isHigherBetter ? 'lower' : 'higher'} than the first.`,
  invalidLimitsUpTo: (max: string) =>
    `The second value must be higher than the first, and at most ${max}.`,
  trips: 'Trips',
  tripTo: (name: string) => `To ${name}`,
  tripTimes: (title: string, start: string, end: string, minutes: number) =>
    `${title}: ${start}–${end}, ${minutes} min`,
  tripLoading: 'Loading the route…',
  tripFailed: 'The route could not be loaded. Check that your routing engine is started.',
  noTrip: (minutes: number) =>
    `No trip was found. The score counts ${minutes} min, but the walk to the stop it counts on may be much longer along the streets.`,
  tripDiffers: (minutes: number) =>
    `The score counts ${minutes} min: it measures the walk to the first stop from the middle of the hexagon.`,
  walkLeg: (minutes: number) => `Walk ${minutes} min`,
  rideLeg: (
    ride: string,
    { from, to, start, end }: Readonly<Record<'from' | 'to' | 'start' | 'end', string>>,
  ) => `${ride} ${start}–${end}, ${from} → ${to}`,
  /** For example "Bus 8B". */
  rideName: (mode: string, line: string) => (line ? `${mode} ${line}` : mode),
  allOnFoot: 'on foot',
  transfersAndRides: (transfers: string, rides: readonly string[]) =>
    `${transfers}: ${rides.join(', ')}`,
  byVehicleTo: {
    bike: (name: string) => `To ${name} by bike`,
    car: (name: string) => `To ${name} by car`,
  },
  routeBy: {
    bike: (minutes: number, kilometres: number) =>
      `Ride ${minutes} min, ${kilometres.toLocaleString('en-GB', { maximumFractionDigits: 1 })} km`,
    car: (minutes: number, kilometres: number) =>
      `Drive ${minutes} min without traffic, ${kilometres.toLocaleString('en-GB', { maximumFractionDigits: 1 })} km`,
  },
  noRouteBy: {
    bike: 'No route by bike was found from here.',
    car: 'No route by car was found from here.',
  },
  tripModes: { tram: 'Tram', bus: 'Bus', train: 'Train', other: 'Ride' },
  resetScore: 'Reset to starting values',
  steady: 'Steady: stays among the best areas when any one weight is moved a step.',
  dependsOn: (criteria: readonly string[]) => `Depends on: ${criteria.join(', ')}`,
  stabilityNote:
    'When the weight of one of these is moved a step, this area is no longer among the ten best.',
  noCriteria: 'Nothing counts now. Choose what matters under Edit.',
  onlyPrice:
    'Price and availability are the same across a postal area, and nothing else counts now. Add a destination to tell places apart.',
  scoreWaiting: 'Scores appear when all travel times are there.',
  topShare: (percent: number) =>
    percent <= 50
      ? `Top ${percent} % of places`
      : `Bottom ${Math.max(1, 101 - percent)} % of places`,
  briefTransit: (name: string) => `Transit · ${name}`,
  briefVehicle: {
    bike: (name: string) => `Bike · ${name}`,
    car: (name: string) => `Car · ${name}`,
  },
  briefAmenities: {
    green: 'Green area',
    forest: 'Forest',
    lake: 'Lake',
    grocery: 'Grocery shop',
    school: 'School',
    daycare: 'Daycare',
    health: 'Health centre',
    pharmacy: 'Pharmacy',
    beach: 'Beach',
    swimmingHall: 'Swimming hall',
    winterSwimming: 'Winter swimming',
    outdoorGym: 'Outdoor gym',
    jogging: 'Jogging track',
    skiing: 'Ski track',
  },
  briefAvailability: 'Availability',
  briefPrice: { sale: 'Price', rent: 'Rent' },
  briefRent: (rent: number) => `${rent.toFixed(2)} €/m²`,
  recentSales: (count: number | null, from: number, to: number) =>
    count === null
      ? `no sales on record ${from}–${to}`
      : `${count.toLocaleString('en-GB')} ${count === 1 ? 'sale' : 'sales'} ${from}–${to}`,
  briefTenancies: (count: number | null) =>
    count === null ? 'under 20 rented' : `${count.toLocaleString('en-GB')} rented`,
  approximately: (value: string) => `≈ ${value}`,
  unknown: 'not known',
  scoreValue: (score: number) => `Score ${score}`,
  scoreRuledOut: 'Left out',
  scoreIncomplete: 'Incomplete',
  allScores: 'All scores',
  points: (points: number) => (points === 1 ? '1 point' : `${points} points`),
  beyondLimit: 'beyond the limit',
  overMinutes: (minutes: number) => `over ${minutes} min`,
  noRecentPrice: 'no published price',
  estimatePrices: 'Estimate where no price is published',

  sourceSummary: (isFailing: boolean, isOnline: boolean): string =>
    isFailing
      ? 'Data: a routing engine does not answer'
      : isOnline
        ? 'Data: travel times online, the rest on this computer'
        : 'Data: scores use only this computer',
  sourcePlaces: { local: 'This computer', online: 'Online', none: 'Not in use' },
  sourceFailing: 'Not answering',
  sourceTransit: 'Public transport times',
  sourceCar: 'Times by car and bike',
  sourceOwnEngine: (host: string) =>
    `Your own routing engine at ${host}, with the timetables it last imported`,
  sourceOwnCarEngine: (host: string) => `Your own routing engine at ${host}`,
  sourceHosted: (host: string) =>
    `Transitous, a shared service at ${host}. Destinations are sent there.`,
  downloadedOn: (date: string) => `, downloaded ${date}`,
  sourceSale: 'Sale prices',
  sourceRent: 'Rents',
  sourcePriceDetail: (from: number, to: number, downloaded: string) =>
    `Statistics Finland, averages of ${from}–${to}${downloaded}`,
  sourceNature: 'Homes, green areas, forests, lakes',
  sourceNatureDetail: (downloaded: string) => `Syke, Corine land cover 2024${downloaded}`,
  sourceShops: 'Shops, schools, daycares, health',
  sourceShopsDetail: (downloaded: string) => `City of Tampere and OpenStreetMap${downloaded}`,
  sourceSports: 'Beaches, swimming halls, tracks, outdoor gyms',
  sourceSportsDetail: (downloaded: string) => `Lipas.fi, University of Jyväskylä${downloaded}`,
  sourceLines: 'Lines and stops on the map',
  sourceLinesDetail: (from: string, to: string, downloaded: string) =>
    `Nysse and Fintraffic, timetable ${from} to ${to}${downloaded}`,
  sourceBaseMap: 'Background map',
  sourceBaseMapDetail: (host: string) => `OpenFreeMap at ${host}, loaded as you move the map`,
  sourceNatureMaps: 'Nature and green cover maps',
  sourceNatureMapsDetail: 'Syke and City of Tampere, loaded when the layer is shown',

  manage: 'Manage',
  saveName: 'Save',
  rename: 'Rename',
  deleteSaved: 'Delete',
  exportOne: 'Export',
  exportAll: 'Export all',
  importFile: 'Import',
  notSaved: 'The browser did not save the last change. It is lost when the page is reloaded.',
  /** For choosing among saved things, by kind. */
  switchers: {
    profiles: {
      label: 'Profile',
      firstName: 'My profile',
      name: 'Name of the profile',
      manage: 'Manage profiles',
      add: 'Save as new',
      all: 'Profiles',
      confirmDelete: (name: string) => `Delete the profile "${name}"?`,
      note: 'A profile holds your destinations and what matters. Changes are saved to the chosen one; "Save as new" starts from a copy. Exported files tell where your destinations are.',
      nothingInFile: 'No profiles were found in the file.',
      imported: (added: number, known: number) =>
        `${added} ${added === 1 ? 'profile' : 'profiles'} added${known > 0 ? `, ${known} there already` : ''}.`,
    },
    homeLists: {
      label: 'List',
      firstName: 'My homes',
      name: 'Name of the list',
      manage: 'Manage lists',
      add: 'New list',
      all: 'Home lists',
      confirmDelete: (name: string) => `Delete the list "${name}" and its homes?`,
      note: 'Copied ads are added to the chosen list. Exported files hold your ratings and notes too.',
      nothingInFile: 'No lists of homes were found in the file.',
      imported: (added: number, known: number) =>
        `${added} ${added === 1 ? 'list' : 'lists'} added${known > 0 ? `, ${known} there already` : ''}.`,
    },
  },

  homes: 'My homes',
  ratings: { yes: 'Yes', maybe: 'Maybe', no: 'No' },
  rated: { yes: 'rated yes', maybe: 'rated maybe', no: 'rated no, not ranked' },
  ratingOf: (address: string) => `Your rating of ${address}`,
  noteOn: (address: string) => `Your note on ${address}`,
  notePlaceholder: 'Your note',
  show: 'Show',
  ratingFilters: {
    all: 'All homes',
    'without-no': 'All but "no"',
    liked: 'Only "yes" and "maybe"',
  },
  homesShown: (shown: number, all: number) => `Showing ${shown} of ${all} homes.`,
  homesUnsure: (count: number) =>
    `${count} of them ${count === 1 ? 'lacks' : 'lack'} a value asked for, and may not fit.`,
  clearFilters: 'Clear filters',
  from: 'from',
  to: 'to',
  filterPrice: { sale: 'Price, €', rent: 'Rent, €' },
  filterArea: 'Size, m²',
  withinReach: (minutes: number, places: number, arriveBy: boolean, time: string, date: string) =>
    `Within ${minutes} min ${arriveBy ? 'to' : 'from'} ${places > 1 ? 'both places' : 'the chosen place'}, ${arriveBy ? 'arriving by' : 'leaving at'} ${time} on ${date}`,
  reachNeedsPlace: 'Within reach: first close this panel and choose a place on the map',
  reachLoading: 'Within reach: calculating travel times…',
  reachFailed: 'Within reach: no travel times now, see "Travel time"',
  reachFact: (time: string, places: number) =>
    `Travel time map: ${time}${places > 1 ? ', the longer of two places' : ''}`,
  reachHint:
    'Travel time between the home and the place chosen for the travel time map; with two places, the longer one.',
  addHome: 'Add a home',
  editHome: 'Edit',
  editHomeNote:
    'Pasting the ad again can bring back what the ad says. If you change the price or size of a home without a link, its ad is then added as another home.',
  homeRepeated: (address: string) => `This home is already on the list: ${address}.`,
  forRent: 'For rent',
  forSale: 'For sale',
  housingTypes: {
    flat: 'Flat',
    terraced: 'Terraced house',
    'semi-detached': 'Semi-detached house',
    detached: 'Detached house',
    other: 'Other or not known',
  },
  importHint:
    'Copy a whole page of ads from Vuokraovi, Etuovi or Oikotie and paste it here. Add more pages the same way.',
  importLabel: 'Copied ads',
  importButton: 'Add homes',
  importCsv: 'Import CSV',
  exportCsv: 'Export CSV',
  csvHint:
    'Adds homes from a spreadsheet saved as CSV. A column named "address" is needed; an exported file shows the others.',
  exportCsvHint:
    'Saves all homes of this list for a spreadsheet, with your ratings and notes. Import the file again to bring your changes back.',
  csvNone: 'No homes were found in the file. It needs a column named "address".',
  csvFailed: 'The file could not be read.',
  csvVerdicts: (count: number) =>
    `The file has another rating or note for ${count} ${count === 1 ? 'home' : 'homes'} here. Replace yours with those of the file? "Cancel" keeps yours and imports the rest.`,
  csvResult: ({
    added,
    updated,
    same,
    skipped,
    unread,
  }: Readonly<Record<'added' | 'updated' | 'same' | 'skipped' | 'unread', number>>) =>
    [
      `${added} ${added === 1 ? 'home' : 'homes'} added`,
      ...(updated > 0 ? [`, ${updated} updated`] : []),
      ...(same > 0 ? [`, ${same} there already`] : []),
      '.',
      ...(skipped > 0
        ? [` ${skipped} ${skipped === 1 ? 'row' : 'rows'} without an address left out.`]
        : []),
      ...(unread > 0
        ? [` ${unread} ${unread === 1 ? 'value' : 'values'} not understood and left empty.`]
        : []),
    ].join(''),
  importNone:
    'No ads were found in the text. Results pages of Vuokraovi, Etuovi and Oikotie can be read.',
  importResult: (added: number, known: number) =>
    `${added} ${added === 1 ? 'home' : 'homes'} added${known > 0 ? `, ${known} there already` : ''}.`,
  switchedToKind: {
    sale: 'Scores now use prices for buying.',
    rent: 'Scores now use prices for renting.',
  },
  homesNeedKind: {
    sale: 'Homes for sale have no score now, as scores are set for renting.',
    rent: 'Homes for rent have no score now, as scores are set for buying.',
  },
  scoreForKind: { sale: 'Score for buying', rent: 'Score for renting' },
  rightOfOccupancy: 'probably right of occupancy',
  occupancy: 'occupancy',
  occupancyNote:
    'Homes under 800 €/m² are taken for right-of-occupancy homes (asumisoikeus). Their ads tell only the payment for moving in, not the monthly charge, so they get no rank while price counts.',
  findingAddresses: (left: number) =>
    `Looking for ${left} ${left === 1 ? 'address' : 'addresses'}…`,
  addressSearchFailed:
    'The address search does not answer. Start your routing engine, and import again after updating it (see README.md).',
  noAddressSearch:
    'Without a routing engine of your own, addresses are not searched for. Set each home on the map yourself.',
  homesNote:
    'Each home is scored by its own price, and by the travel times and walks of its surroundings, about 200 m across.',
  homesRanked: (ranked: number, all: number) => `${ranked} of ${all} ranked`,
  homeRank: (rank: string, all: number) => `#${rank} of ${all} homes`,
  rankAndRange: (rank: number, from: number, to: number) =>
    from === to ? String(rank) : `${rank} (${from}–${to})`,
  rankRangeNote:
    'A range such as 1–4 tells how the rank changes when any one weight is moved a step. Without a range it does not change.',
  homeLine: (rank: string, facts: string) => `Also here: ${rank}${facts}`,
  rankPrefix: (rank: number) => `#${rank} · `,
  euros: (price: number) => `${price.toLocaleString('en-GB')} €`,
  eurosAMonth: (price: number) =>
    `${price.toLocaleString('en-GB', { minimumFractionDigits: Number.isInteger(price) ? 0 : 2 })} €/month`,
  squareMetres: (area: number) => `${area.toLocaleString('en-GB')} m²`,
  builtIn: (year: number) => `built ${year}`,
  freeNow: 'free now',
  freeFrom: (date: string) => `free ${date}`,
  streetOnly: 'street only',
  streetOnlyNote: 'The building was not found, so the home is at the middle of its street.',
  openTable: 'Table: edit and compare',
  closeTable: 'Close the table',
  columns: {
    rank: '#',
    score: 'Score',
    rating: 'Rating',
    note: 'Note',
    address: 'Address',
    price: '€',
    area: 'm²',
    perM2: '€/m²',
    aboveArea: 'vs area',
    rooms: 'Rooms',
    floor: 'Floor',
    year: 'Built',
    free: 'Free',
    reach: 'Chosen place',
  },
  aboveAreaHint:
    'Compared with the average €/m² of homes with as many rooms in the postal area. For homes on sale the ads do not tell the charges paid each month. For rents the average is what tenants of non-subsidised homes paid in the last years on record. It is estimated where none is published.',
  signedPercent: (share: number) => {
    const percent = Math.round(share * 100);
    return `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent)} %`;
  },
  noValue: '–',
  now: 'now',
  removeHomeAt: (address: string) => `Remove ${address}`,
  onFloor: (floor: string) => `floor ${floor}`,
  notOnMap: 'not on the map',
  notOnMapNote: 'This address was not found. Set it on the map to have it scored.',
  outsideHomes: 'no residential area here',
  setOnMap: 'Set on the map',
  moveOnMap: 'Move on the map',
  clickHome: (address: string) => `Click the map where ${address} is.`,
  cancel: 'Cancel',
  openAd: 'Open the ad',
  removeAllHomes: 'Remove all homes',
  confirmRemoveAll: (count: number) => `Remove all ${count} homes?`,
  areaAverage: (price: string) => `area average ${price}`,
  noAreaAverage: 'area average not known',

  transitTitle: 'Public transport',
  transitLines: 'Lines',
  transitStops: 'Stops (zoom in to see)',
  modes: { tram: 'Tram', bus: 'Bus', train: 'Train' },
  lineNumbersLabel: 'Only these lines',
  lineNumbersPlaceholder: 'for example 1, 8A, M',
  unknownLines: (numbers: string) => `No such line: ${numbers}`,
  selectedLine: (number: string, name: string) => `Line ${number}: ${name}`,
  clearSelection: 'Clear selection',
  linesHere: 'Lines here',
  stopDetails: (code: string, zone: string) => `Stop ${code}, zone ${zone}`,
  trainStation: 'Train station. Only local trains are listed.',
  noLinesAtStop: 'No lines in the current timetable.',
  feedValidity: (from: string, to: string) => `Bus and tram timetable valid ${from} to ${to}.`,
  feedNotCurrent: 'It does not cover today; run "npm run data" to update it.',
  transitFailed: 'Transit data could not be loaded. Run "npm run data", then reload the page.',
};

export type Strings = typeof en;
