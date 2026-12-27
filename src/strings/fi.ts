import type { Strings } from './en';

const number = (value: number, options?: Intl.NumberFormatOptions) =>
  value.toLocaleString('fi-FI', options);
/** With two decimals, for rents per square metre. */
const cents = (value: number) =>
  number(value, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** Finnish puts what is counted in the singular after 1, and in the partitive after others. */
const counted = (count: number, one: string, many: string) =>
  `${number(count)} ${count === 1 ? one : many}`;

/** All user-facing text in Finnish. The type makes sure that nothing in `en.ts` is missing. */
export const fi: Strings = {
  appTitle: 'Tampereen asuntokartta',
  language: 'Kieli',
  browserLanguage: (name) => `Selaimen mukaan (${name})`,
  languageNotSaved: 'Selain ei tallentanut valintaa, joten kieli ei vaihdu.',
  about: 'Tietoja',
  timetablesUntil: (date) => `Aikataulut ulottuvat päivään ${date}`,
  regionOnly: 'Kadut ja osoitteet kattavat vain Tampereen seudun.',
  dataTitle: 'Missä tiedot ovat',
  credits: 'Lähteet ja lisenssit',
  sourceCode: 'Lähdekoodi',
  releases: 'Versiot',
  mapControls: {
    'AttributionControl.ToggleAttribution': 'Näytä tai piilota lähteet',
    'Map.Title': 'Kartta',
    'Marker.Title': 'Karttamerkki',
    'NavigationControl.ResetBearing':
      'Kierrä karttaa vetämällä, palauta pohjoinen ylös napsauttamalla',
    'NavigationControl.ZoomIn': 'Lähennä',
    'NavigationControl.ZoomOut': 'Loitonna',
    'Popup.Close': 'Sulje ikkuna',
  },

  layerPanelTitle: 'Karttatasot',
  noLayers: 'Ei vielä karttatasoja.',
  layerOptions: 'Asetukset',
  optionsOf: (layer) => `Karttatason asetukset: ${layer}`,
  opacity: 'Peittävyys',
  opacityLabel: (layer) => `Peittävyys: ${layer}`,
  baseMapFailed: 'Taustakarttaa ei voitu ladata. Tarkista verkkoyhteys ja lataa sivu uudelleen.',

  noOrigin: 'Valitse paikka napsauttamalla kartan tyhjää kohtaa tai pysäkkiä.',
  originAt: (lat, lon) => `${lat}, ${lon}`,
  originMarker: 'Valittu paikka. Siirrä vetämällä.',
  originNumber: (number) => `Paikka ${number}. Siirrä vetämällä.`,
  clearOrigin: 'Poista',
  clearOriginNumber: (number) => `Poista paikka ${number}`,
  addSecondOrigin: 'Lisää toinen paikka',
  cancelSecondOrigin: 'Peruuta',
  pickSecondOrigin: 'Valitse toinen paikka napsauttamalla karttaa.',
  bothOrigins:
    'Väritetty alue on rajan sisällä molemmista paikoista; väri kertoo pidemmän matka-ajan. Kartan napsautus siirtää paikkaa 1.',
  startHere: 'Valitse tämä pysäkki',

  coverageTitle: 'Matka-aika',
  coverageLayer: 'Saavutettava alue',
  maxTravelTime: 'Enintään',
  minutes: (minutes) => `${minutes} min`,
  showBands: 'Väritä matka-ajan mukaan',
  gradientLabel: (max) => `Väriasteikko 0–${max} minuuttia`,
  showTransfers: 'Rajaa vaihtojen määrän mukaan',
  transfersNote: 'Viivan kohdalla vaihtojen määrä muuttuu. Määrä on merkitty alueille.',
  typical: 'Tyypillinen aika tunnin sisällä',
  typicalNote: (from, to, count, arriveBy) =>
    `Keskimmäinen ${count} ajasta, kun ${arriveBy ? 'perillä ollaan' : 'lähdetään'} klo ${from}–${to}. Näin yksi hyvä tai huono minuutti ei ratkaise.`,
  typicalUnavailable: 'Tämä vaatii oman reititysmoottorin, ks. README.md.',
  direction: 'Suunta',
  departAt: 'Lähtö paikasta',
  arriveBy: 'Perillä paikassa viimeistään',
  date: 'Päivä',
  time: 'Kello',
  onFoot: (minutes) => `${minutes} kävellen`,
  byTransit: (minutes, transfers) => `${minutes}, ${transfers}`,
  transfers: (count) => (count === 0 ? 'ei vaihtoja' : counted(count, 'vaihto', 'vaihtoa')),
  invalidDeparture: (from, to) => `Valitse kellonaika ja päivä väliltä ${from} – ${to}.`,
  coverageLoading: 'Lasketaan matka-aikoja…',
  coverageSource: (host, isHosted) =>
    isHosted ? `Matka-ajat: verkosta, ${host}` : `Matka-ajat: oma reititysmoottori (${host})`,
  walksEstimated:
    'Kävelyt on arvioitu linnuntietä. Komento "npm run engine" laskee kävelyt katuja pitkin.',
  nothingReachable: 'Mikään paikka ei ole tunnin sisällä molemmista paikoista.',
  timeFrom: (number, time) => `Paikka ${number}: ${time}`,
  beyondMaximum: (minutes) => `yli ${minutes} min`,
  coverageFailed:
    'Matka-aikoja ei voitu ladata. Jos reititys on omalla koneellasi, tarkista, että moottori on käynnissä.',
  retry: 'Yritä uudelleen',

  timetable: 'Aikataulu',
  timetableOf: (stop, code) => `${stop} (${code})`,
  timetableNote:
    'Kaikki lähdöt keskiyöstä keskiyöhön. Vuorovälit ovat keskiarvoja merkityiltä tunneilta: ”10 min” tarkoittaa lähtöä 10 minuutin välein, ”2 ×” yhteensä kahta lähtöä.',
  stationNote: 'Vain lähijunat M ja R, kaikkiin suuntiin.',
  timetableLoading: 'Ladataan aikataulua…',
  timetableFailed: 'Aikataulua ei voitu ladata. Suorita komento "npm run data" ja yritä uudelleen.',
  unusualDay: (weekday, count, usual) =>
    `Poikkeava ${weekday}: ${counted(count, 'lähtö', 'lähtöä')}, tavallisesti ${usual}.`,
  noDepartures: 'Ei lähtöjä tänä päivänä.',
  noLineChosen: 'Valitse vähintään yksi linja.',
  previousDay: 'Edellinen päivä',
  nextDay: 'Seuraava päivä',
  closeTimetable: 'Sulje aikataulu',
  invalidTimetableDate: (from, to) => `Valitse päivä väliltä ${from} – ${to}.`,
  timetableColumns: {
    line: 'Linja',
    to: 'Määränpää',
    first: 'Ensimmäinen',
    last: 'Viimeinen',
    count: 'Lähtöjä',
    longestGap: (from, to) => `Pisin väli ${from}–${to}`,
  },
  dayParts: {
    morning: 'Aamu',
    day: 'Päivä',
    afternoon: 'Iltapäivä',
    evening: 'Ilta',
    night: 'Yö',
  },
  hours: (from, to) => `${from}–${to}`,
  chosenTogether: 'Valitut linjat yhteensä',
  showLine: (line, to) => `Näytä linja ${line}, määränpää ${to}`,
  timesADay: (count) => `${count} ×`,
  gap: (minutes) =>
    minutes < 90 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`,
  hour: 'Tunti',
  perHour: 'Määrä',
  departureTimes: 'Minuutit yli tasatunnin ja linja',
  departureTitle: (time, line, to) => `${time}, linja ${line}, määränpää ${to}`,

  landCover: 'Luonto ja pellot (seutu)',
  landCoverCategories: {
    forest: 'Metsä',
    recreation: 'Puistot, liikunta, mökit',
    open: 'Niitty ja kosteikko',
    farmland: 'Pelto',
  },
  greenCover: 'Viherpeite (Tampere, lähennä)',
  greenClasses: {
    low: 'Matala kasvillisuus',
    trees2: 'Puut 2–4 m',
    trees4: 'Puut 4–10 m',
    trees10: 'Puut 10–15 m',
    trees15: 'Puut 15–20 m',
    trees20: 'Puut yli 20 m',
  },
  greenShare: 'Vihreän osuus kuusikulmioittain (seutu)',
  greenShareClass: (from, to) => `${from}–${to} %`,
  greenShareNote:
    'Metsän, puiston, niityn tai suon osuus maa-alasta. Peltoja ja asuinalueiden pihoja ei lasketa.',
  greenShareAt: (percent) => `${percent} % vihreää`,
  greenShareFailed:
    'Vihreän osuutta ei voitu ladata. Suorita komento "npm run data" ja lataa sivu uudelleen.',
  parks: 'Puistot',
  unnamedPark: 'Nimetön viheralue',
  parkClasses: {
    'YLEISET VIHERALUEET': 'Yleinen viheralue',
    SUOJAVIHERALUEET: 'Suojaviheralue',
    SUOJELUALUEET: 'Suojelualue',
    LIIKUNTAVIHERALUEET: 'Liikuntaviheralue',
    ERITYISALUEET: 'Erityisalue',
    'MUUT VIHERALUEET': 'Muu viheralue',
  },
  area: (squareMetres) =>
    squareMetres >= 10_000
      ? `${number(squareMetres / 10_000, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ha`
      : `${number(Math.round(squareMetres))} m²`,
  parksFailed: 'Puistoja ei voitu ladata. Suorita komento "npm run data" ja lataa sivu uudelleen.',

  services: 'Palvelut (näkyvät lähennettäessä)',
  serviceTypes: {
    grocery: 'Ruokakaupat',
    daycare: 'Päiväkodit',
    school: 'Peruskoulut',
    college: 'Lukiot ja muut oppilaitokset',
    health: 'Terveysasemat ja sairaalat',
    pharmacy: 'Apteekit',
  },
  serviceType: {
    grocery: 'Ruokakauppa',
    daycare: 'Päiväkoti',
    school: 'Peruskoulu',
    college: 'Lukio tai muu oppilaitos',
    health: 'Terveysasema tai sairaala',
    pharmacy: 'Apteekki',
  },
  servicesNote:
    'Tampereen ulkopuolelta puuttuu paikkoja, varsinkin päiväkoteja. Yksityisiä lääkäriasemia ei näytetä. Lähin koulu ei aina ole lapsen oma lähikoulu.',
  schoolGrades: (grades) => `luokat ${grades}`,
  eveningCare: 'ilta- tai vuorohoitoa',
  website: 'Verkkosivu',
  chooseService: 'Valitse tämä paikka',
  servicesFailed:
    'Palveluja ei voitu ladata. Suorita komento "npm run data" ja lataa sivu uudelleen.',

  sports: 'Liikunta ja uinti (näkyvät lähennettäessä)',
  sportTypes: {
    beach: 'Uimarannat',
    swimmingHall: 'Uimahallit',
    winterSwimming: 'Talviuintipaikat',
    outdoorGym: 'Ulkokuntosalit',
    jogging: 'Kuntoradat',
    skiing: 'Hiihtoladut',
  },
  sportType: {
    beach: 'Yleinen uimaranta',
    swimmingHall: 'Uimahalli',
    winterSwimming: 'Talviuintipaikka',
    outdoorGym: 'Ulkokuntosali',
    jogging: 'Kuntorata',
    skiing: 'Hiihtolatu',
  },
  facilities: { toilet: 'wc', changingRoom: 'pukuhuone', sauna: 'saunatilat' },
  trackLength: (km) => `${number(km)} km`,
  allLit: 'valaistu',
  trackLit: (km) => `valaistu ${number(km)} km`,
  sportsNote:
    'Tiedot ovat valtakunnallisesta rekisteristä, jota kunnat ylläpitävät itse. Ladut näkyvät myös lumettomana aikana. Talviuinti voi olla vain jäsenille tai maksullista.',
  sportsFailed:
    'Liikuntapaikkoja ei voitu ladata. Suorita komento "npm run data" ja lataa sivu uudelleen.',

  prices: 'Asuntojen hinnat',
  priceMeasure: 'Näytettävä hinta',
  dwellingType: 'Asuntotyyppi',
  pricePeriod: 'Ajanjakso',
  salePrice: 'Myyntihinta, €/m²',
  dwellingTypes: {
    flat1: 'Yksiöt',
    flat2: 'Kaksiot',
    flat3: 'Kerrostaloasunnot, vähintään kolme huonetta',
    terraced: 'Rivitalot',
  },
  period: (period) => period.replace('Q', ' Q'),
  salePriceValue: (price) => `${number(price)} €/m²`,
  saleCount: (count) => counted(count, 'kauppa', 'kauppaa'),
  currentRent: 'Vuokra, €/m²/kk',
  currentRentNote:
    'Voimassa olevien vapaarahoitteisten vuokrasuhteiden keskiarvo. Julkaistaan vain kolmelle Tampereen alueelle, joista kukin koostuu useasta postinumerosta.',
  archivedRent: (last) => `Postinumeroalueen vuokra, ${last} asti`,
  archivedRentNote: (last) =>
    `Voimassa olevien vapaarahoitteisten vuokrasuhteiden keskiarvo, €/m²/kk. Arkistoitu: uudempia tietoja kuin ${last} ei tule.`,
  rentValue: (rent) => `${cents(rent)} €/m²/kk`,
  tenancyCount: (count) => counted(count, 'vuokrasuhde', 'vuokrasuhdetta'),
  dwellingSize: 'Koko, m²',
  dwellingSizeHint: 'kokonaishintaa varten',
  saleTotal: (price, sizeM2) =>
    `Noin ${number(Math.round((price * sizeM2) / 1000) * 1000)} €, kun koko on ${number(sizeM2)} m²`,
  rentTotal: (rent, sizeM2) =>
    `Noin ${number(Math.round((rent * sizeM2) / 10) * 10)} €/kk, kun koko on ${number(sizeM2)} m²`,
  priceWithheld: 'Hintaa ei julkaista',
  noPrice: 'Ei tietoa',
  noPriceLegend: 'Ei tietoa',
  priceBelow: (price) => `Alle ${price}`,
  priceFrom: (price) => `Vähintään ${price}`,
  postalArea: (code, name, municipality) =>
    `${code} ${name}${municipality ? `, ${municipality}` : ''}`,
  trendNoPlace: 'Valitse paikka kartalta, niin näet tässä sen alueen hintakehityksen.',
  trendNoPrices: 'Tälle valinnalle ei ole julkaistu hintoja.',
  trendLabel: (type, measure) => `Viivakaavio: ${type}, ${measure}`,
  trendTitle: 'Hintakehitys',
  trendTable: 'Näytä taulukkona',
  pricesFailed:
    'Hintatietoja ei voitu ladata. Suorita komento "npm run data" ja lataa sivu uudelleen.',

  undo: 'Kumoa',
  undone: 'Kumottu.',
  wasRemoved: (name) => `Poistettu: ${name}`,
  wasChanged: (name) => `Muutettu: ${name}`,
  wasReset: 'Alkuarvot palautettu.',
  allRemoved: 'Kaikki asunnot poistettu.',
  close: 'Sulje',
  done: 'Valmis',
  remove: 'Poista',
  andMore: (action) => `${action}…`,
  renamed: 'Nimi vaihdettu.',
  backTo: (view) => `‹ ${view}`,
  map: 'Kartta',
  results: 'Tulokset',
  editCriteria: 'Muokkaa',
  homesTab: (count) => (count === 0 ? 'Omat asunnot' : `Omat asunnot (${count})`),
  areasTab: 'Alueet',
  onlyTampere: 'Vain Tampereella',
  allLeftOut: 'Kaikki alueet jäävät pois. Väljennä jotakin rajaa kohdassa Muokkaa.',
  firstQuestion: 'Missä käyt usein?',
  firstQuestionNote:
    'Töissä, koulussa tai ystävän luona. Paikat järjestetään sen mukaan, miten helposti pääset perille. Voit lisätä muita kohteita ja valita, mikä muu on tärkeää, myöhemmin.',
  goWithout: 'Jatka ilman kohdetta',
  searchLabel: 'Osoite tai paikka',
  searchPlaceholder: 'Vähintään kolme kirjainta',
  clickInstead: 'Napsauta mieluummin karttaa',
  chooseOnMap: 'Valitse kartalta',
  searchFailed: 'Osoitehaku ei vastaa. Käynnistä reititysmoottorisi tai napsauta karttaa.',
  nothingFound: 'Seudulta ei löytynyt mitään.',
  stopKind: 'pysäkki',
  limitOf: (name, minutes, isLimit) => `${name} ${isLimit ? '≤' : '~'} ${minutes} min`,
  byVehicle: { bike: (name) => `${name} pyörällä`, car: (name) => `${name} autolla` },
  timeTo: (time, name) => `${name} ${time}`,
  previousPlace: 'Edellinen',
  nextPlace: 'Seuraava',
  placeOf: (at, of) => `${at}/${of}`,
  whyScore: 'Mistä pisteet tulevat',
  route: 'Reitti',
  bestSpot: 'Tämän postinumeroalueen paras kohta.',
  fromTo: (start, end) => `${start}–${end}`,
  driveOnly: (minutes) => `ajoa ${minutes} min ilman ruuhkaa`,
  averageOf: (from, to) => `keskiarvo ${from}–${to}`,
  estimatedFrom: {
    types: 'arvio alueen muista asuntotyypeistä',
    municipality: (name) => `karkea arvio koko kunnasta: ${name}`,
    region: 'karkea arvio koko seudusta',
  },
  criteriaNote: 'Kartta muuttuu valintojesi mukaan.',
  little: 'Vähän',
  much: 'Paljon',
  nearby: 'Lähellä',
  home: 'Asunto',
  addNearby: 'Lisää jotain lähelle…',
  limitNames: (isHigherBetter) =>
    isHigherBetter
      ? { ideal: 'Täydet pisteet alkaen', unacceptable: 'Ei pisteitä asti' }
      : { ideal: 'Täydet pisteet asti', unacceptable: 'Ei pisteitä alkaen' },
  leaveOut: (limit, isHigherBetter) =>
    `Jätä pois paikat, joissa on ${isHigherBetter ? 'alle' : 'yli'} ${limit}`,
  atMost: (limit, isHigherBetter) => `${isHigherBetter ? 'Vähintään' : 'Enintään'} ${limit}`,
  bestWithin: (limit, isHigherBetter) =>
    `Paras, kun ${isHigherBetter ? 'vähintään' : 'enintään'} ${limit}`,
  transitBy: (time) => `Joukkoliikenne, perillä ${time}.`,
  travelLimits: {
    transit: (limits, weight) => `Joukkol.: ${limits}, paino ${weight}`,
    bike: (limits, weight) => `Pyörä: ${limits}, paino ${weight}`,
    car: (limits, weight) => `Auto: ${limits}, paino ${weight}`,
  },
  sheetHeight: (height) => `Paneelin korkeus: ${height}. Muuta napauttamalla tai vetämällä.`,
  sheetHeights: { strip: 'matala', half: 'puolet', full: 'täysi' },
  addHomes: 'Lisää asuntoja',
  typeInTable: 'Kirjoita taulukkoon',
  importNote: 'Asunnot tallennetaan vain tähän selaimeen.',
  noHomes: 'Ei vielä asuntoja',
  noHomesHint: 'Kopioi ilmoitussivu ja liitä se tähän, tai kirjoita osoite.',
  noneFits: 'Yksikään asunto ei sovi rajaukseen.',
  filterButton: (count) => (count === 0 ? 'Rajaa' : `Rajaa (${count})`),
  pasteAds: 'Liitä ilmoituksia',
  showHome: 'Näytä',
  showHomeAt: (address) => `Näytä kartalla: ${address}`,
  lookingUp: 'haetaan osoitetta…',
  noScore: 'Ei vielä pisteitä: puuttuva tieto näkyy yllä.',
  cellOf: (field, address) => `${field}: ${address || 'uusi asunto'}`,
  columnSets: { name: 'Sarakkeet', facts: 'Muokkaa tietoja', distances: 'Vertaa etäisyyksiä' },
  tableHints: {
    facts:
      'Napsauta solua ja kirjoita. Enter vie alas, Tab oikealle, ja Esc palauttaa entisen. Pisteet ja €/m² lasketaan itsestään. Järjestä napsauttamalla otsikkoa.',
    distances:
      'Matka-ajat ja kävelymatkat lasketaan osoitteesta. Järjestä napsauttamalla otsikkoa.',
  },
  fieldHints: {
    address: 'Katu 1, Kaupunginosa',
    floor: '2/5',
    layout: '2h + k + s',
    url: 'https://',
  },
  problems: {
    needed: 'Asunnolla on oltava osoite.',
    number: 'Kirjoita nollaa suurempi luku, kuten 57,5 tai 1200, enintään kahdella desimaalilla.',
    floor: 'Kirjoita kerros, tai kerros ja kerrosten määrä, kuten 2/5.',
    year: 'Kirjoita vuosi neljällä numerolla.',
    free: 'Kirjoita päivä, kuten 1.2.2027, tai ”heti”.',
    url: 'Linkin alussa on https://',
  },
  homeFields: {
    address: 'Osoite',
    kind: 'Myynti vai vuokra',
    price: 'Hinta, €',
    rent: 'Vuokra, €/kk',
    area: 'Koko, m²',
    rooms: 'Huoneita',
    layout: 'Huoneisto',
    floor: 'Kerros',
    type: 'Tyyppi',
    year: 'Valmistunut',
    free: 'Vapautuu',
    url: 'Linkki ilmoitukseen',
  },

  findPlaces: 'Etsi asuinpaikkaa',
  scoreTitle: 'Etsi asuinpaikkaa',
  scoreFailed:
    'Asuinpaikkojen vertailun tiedot puuttuvat tai ovat vanhentuneet. Suorita komento "npm run data" ja lataa sivu uudelleen.',
  destinations: 'Missä käyt usein',
  addDestination: 'Lisää kohde',
  clickDestination: 'Napsauta karttaa siinä kohdassa, johon kuljet.',
  arrivalNote:
    'Joukkoliikenteen aika on parhaasta matkasta, jolla olet perillä tunnin sisällä ennen saapumisaikaa tänä päivänä. Odotus perillä ei vaikuta pisteisiin.',
  timetableDate: 'Aikataulupäivä',
  invalidDate: (from, to) =>
    `Valitse päivä väliltä ${from} – ${to}. Viimeisin kelvollinen päivä jää käyttöön.`,
  maxDestinations: (count) => `Kohteita voi olla enintään ${count}.`,
  newDestination: (number) => `Kohde ${number}`,
  destinationName: 'Nimi',
  arrivalTime: (name) => `Viimeinen saapumisaika: ${name}`,
  removeDestination: (name) => `Poista ${name}`,
  criteria: 'Mikä on tärkeää',
  transitTo: (name) => `Joukkoliikenteellä: ${name}`,
  travelTo: (name) => `Kulkutapa: ${name}`,
  travelByLabel: 'Kulkutapa',
  travelBy: {
    transit: 'Joukkoliikenne',
    walk: 'Kävellen',
    bike: 'Pyörä',
    car: 'Auto',
    none: 'Ei huomioida',
  },
  countedApart: 'Jokainen valittu kulkutapa vaikuttaa erikseen omalla painollaan.',
  quickestCounts: 'Jos valitset useita, kussakin paikassa lasketaan nopein, minuutteina.',
  hillsNote: 'Pyöräilyn nopeus on 15 km/h. Mäkiä ei oteta huomioon.',
  needsEngineFor: (ways) => `${ways}: vaatii oman reititysmoottorin, ks. README.md.`,
  needsWays:
    'Pyörä ja auto vaativat oman reititysmoottorin. Suorita komento "npm run engine" ja lataa sivu uudelleen.',
  arriveAt: 'Perillä viimeistään',
  vehicleTo: { bike: (name) => `Pyörällä: ${name}`, car: (name) => `Autolla: ${name}` },
  carUnavailable: 'Ei käytössä. Auto- ja pyöräajat vaativat oman reititysmoottorin, ks. README.md.',
  streetsLoading: { bike: 'Ladataan pyöräaikoja…', car: 'Ladataan ajoaikoja…' },
  streetsFailed:
    'Auto- ja pyöräaikojen reititysmoottori ei vastaa. Käynnistä se tai valitse toinen kulkutapa.',
  unreachableBy: {
    bike: 'Yhtään asuinaluetta ei ole pyörämatkan päässä, tai merkin lähellä ei ole katua.',
    car: 'Yhtään asuinaluetta ei ole ajomatkan päässä, tai merkin lähellä ei ole tietä.',
  },
  noStreet: 'lähellä ei ole tietä',
  trafficPercent: 'Ruuhkalisä, %',
  parkingMinutes: 'Pysäköinti, min',
  amenities: {
    green: 'Puisto tai muu viheralue',
    forest: 'Metsä (vähintään 20 ha)',
    lake: 'Järvi',
    grocery: 'Ruokakauppa',
    school: 'Peruskoulu',
    daycare: 'Päiväkoti',
    health: 'Terveysasema tai sairaala',
    pharmacy: 'Apteekki',
    beach: 'Yleinen uimaranta',
    swimmingHall: 'Uimahalli',
    winterSwimming: 'Talviuintipaikka',
    outdoorGym: 'Ulkokuntosali',
    jogging: 'Kuntorata',
    skiing: 'Hiihtolatu',
  },
  amenityNotes: {
    school: 'Lähin koulu luokka-asteista riippumatta. Se ei aina ole lapsen oma lähikoulu.',
    daycare:
      'Tampereen ulkopuolelta tiedoista puuttuu monta päiväkotia, joten paikat siellä voivat saada liian vähän pisteitä.',
    winterSwimming: 'Osa on vain jäsenille tai maksullisia.',
    jogging: 'Radan lähimpään kohtaan.',
    skiing: 'Ladun lähimpään kohtaan, oli lunta tai ei.',
  },
  nearerDaycare: 'lähempi voi puuttua tiedoista',
  addCriterion: 'Lisää kriteeri…',
  removeCriterion: (criterion) => `Poista: ${criterion}`,
  criterionGroups: {
    nature: 'Luonto',
    services: 'Palvelut',
    sports: 'Liikunta',
    housing: 'Asunnot',
  },
  streetWalkNote:
    'Matkat kulkevat katuja ja polkuja pitkin kuusikulmion keskeltä. Lyhimmät kävelymatkat ja ne, joille ei löydy reittiä, on arvioitu linnuntietä.',
  walkNote:
    'Kävelymatkat on arvioitu linnuntietä. Teiden, ratojen ja vesistöjen kohdalla ne voivat olla pidempiä.',
  metresUnit: 'm',
  walkMetres: (metres) => `${number(metres)} m`,
  minutesBy: {
    walk: (minutes) => `${minutes} min kävellen`,
    bike: (minutes) => `${minutes} min pyörällä`,
    car: (minutes) => `${minutes} min autolla`,
  },
  noneNearby: 'ei yhtään seudulla',
  unnamedService: 'nimi puuttuu tiedoista',
  toGet: { sale: 'Ostettavaksi', rent: 'Vuokralle' },
  availability: 'Tarjonta',
  availabilityUnit: { sale: 'kauppaa vuodessa', rent: 'vuokrasuhdetta' },
  availabilityNote: {
    sale: 'Tämän tyyppisten asuntojen kaupat postinumeroalueella viime vuosina, ei nyt myynnissä olevia. Omakotitaloista ei ole tietoa.',
    rent: 'Tämän tyyppiset vuokratut asunnot postinumeroalueella, ei nyt vapaana olevia. Alle 20:n määriä ei julkaista, ja ne lasketaan nollaksi.',
  },
  salesAYear: (perYear) => `${counted(perYear, 'kauppa', 'kauppaa')} vuodessa`,
  priceUnit: (kind) => (kind === 'sale' ? '€/m²' : '€/m²/kk'),
  minutesUnit: 'min',
  weightOf: (criterion) => `Paino: ${criterion}`,
  invalidLimits: (isHigherBetter) =>
    `Jälkimmäisen arvon on oltava ${isHigherBetter ? 'pienempi' : 'suurempi'} kuin ensimmäisen.`,
  invalidLimitsUpTo: (max) =>
    `Jälkimmäisen arvon on oltava suurempi kuin ensimmäisen ja enintään ${max}.`,
  trips: 'Matkat',
  tripTo: (name) => `Kohde: ${name}`,
  tripTimes: (title, start, end, minutes) => `${title}: ${start}–${end}, ${minutes} min`,
  tripLoading: 'Ladataan reittiä…',
  tripFailed: 'Reittiä ei voitu ladata. Tarkista, että reititysmoottorisi on käynnissä.',
  noTrip: (minutes) =>
    `Matkaa ei löytynyt. Pisteissä on ${minutes} min, mutta kävely pysäkille voi olla katuja pitkin paljon pidempi.`,
  tripDiffers: (minutes) =>
    `Pisteissä on ${minutes} min, sillä niissä kävely ensimmäiselle pysäkille mitataan kuusikulmion keskeltä.`,
  walkLeg: (minutes) => `Kävely ${minutes} min`,
  rideLeg: (ride, { from, to, start, end }) => `${ride} ${start}–${end}, ${from} → ${to}`,
  rideName: (mode, line) => (line ? `${mode} ${line}` : mode),
  allOnFoot: 'kävellen',
  transfersAndRides: (transfers, rides) => `${transfers}: ${rides.join(', ')}`,
  byVehicleTo: {
    bike: (name) => `Kohde pyörällä: ${name}`,
    car: (name) => `Kohde autolla: ${name}`,
  },
  routeBy: {
    bike: (minutes, kilometres) =>
      `Pyöräilyä ${minutes} min, ${number(kilometres, { maximumFractionDigits: 1 })} km`,
    car: (minutes, kilometres) =>
      `Ajoa ${minutes} min ilman ruuhkaa, ${number(kilometres, { maximumFractionDigits: 1 })} km`,
  },
  noRouteBy: {
    bike: 'Pyöräreittiä ei löytynyt tästä.',
    car: 'Autoreittiä ei löytynyt tästä.',
  },
  tripModes: { tram: 'Ratikka', bus: 'Bussi', train: 'Juna', other: 'Kyyti' },
  resetScore: 'Palauta alkuarvot',
  steady:
    'Vakaa: pysyy parhaiden alueiden joukossa, kun mitä tahansa yhtä painoa muutetaan pykälän verran.',
  dependsOn: (criteria) => `Riippuu näistä: ${criteria.join(', ')}`,
  stabilityNote:
    'Kun jonkin näistä painoa muutetaan pykälän verran, alue ei enää ole kymmenen parhaan joukossa.',
  noCriteria: 'Mikään ei vaikuta nyt. Valitse kohdassa Muokkaa, mikä on tärkeää.',
  onlyPrice:
    'Hinta ja tarjonta ovat samat koko postinumeroalueella, eikä mikään muu vaikuta nyt. Lisää kohde, niin paikat erottuvat toisistaan.',
  scoreWaiting: 'Pisteet näytetään, kun kaikki matka-ajat on laskettu.',
  topShare: (percent) =>
    percent <= 50
      ? `Paikkojen paras ${percent} %`
      : `Paikkojen heikoin ${Math.max(1, 101 - percent)} %`,
  briefTransit: (name) => `Joukkol. · ${name}`,
  briefVehicle: { bike: (name) => `Pyörä · ${name}`, car: (name) => `Auto · ${name}` },
  briefAmenities: {
    green: 'Viheralue',
    forest: 'Metsä',
    lake: 'Järvi',
    grocery: 'Ruokakauppa',
    school: 'Koulu',
    daycare: 'Päiväkoti',
    health: 'Terveysasema',
    pharmacy: 'Apteekki',
    beach: 'Uimaranta',
    swimmingHall: 'Uimahalli',
    winterSwimming: 'Talviuinti',
    outdoorGym: 'Ulkokuntosali',
    jogging: 'Kuntorata',
    skiing: 'Hiihtolatu',
  },
  briefAvailability: 'Tarjonta',
  briefPrice: { sale: 'Hinta', rent: 'Vuokra' },
  briefRent: (rent) => `${cents(rent)} €/m²`,
  recentSales: (count, from, to) =>
    count === null
      ? `ei kauppoja tiedoissa ${from}–${to}`
      : `${counted(count, 'kauppa', 'kauppaa')} ${from}–${to}`,
  briefTenancies: (count) =>
    count === null ? 'alle 20 vuokrattua' : `${number(count)} vuokrattua`,
  approximately: (value) => `≈ ${value}`,
  unknown: 'ei tiedossa',
  scoreValue: (score) => `Pisteet ${score}`,
  scoreRuledOut: 'Jätetty pois',
  scoreIncomplete: 'Tietoja puuttuu',
  allScores: 'Kaikki pisteet',
  points: (points) => counted(points, 'piste', 'pistettä'),
  beyondLimit: 'rajan ulkopuolella',
  overMinutes: (minutes) => `yli ${minutes} min`,
  noRecentPrice: 'ei julkaistua hintaa',
  estimatePrices: 'Arvioi, jos hintaa ei ole julkaistu',

  sourceSummary: (isFailing, isOnline) =>
    isFailing
      ? 'Tiedot: reititysmoottori ei vastaa'
      : isOnline
        ? 'Tiedot: matka-ajat verkosta, muut tältä koneelta'
        : 'Tiedot: pisteet lasketaan vain tällä koneella',
  sourcePlaces: { local: 'Tämä kone', online: 'Verkossa', none: 'Ei käytössä' },
  sourceFailing: 'Ei vastaa',
  sourceTransit: 'Joukkoliikenteen ajat',
  sourceCar: 'Auto- ja pyöräajat',
  sourceOwnEngine: (host) =>
    `Oma reititysmoottori osoitteessa ${host}, viimeksi tuoduilla aikatauluilla`,
  sourceOwnCarEngine: (host) => `Oma reititysmoottori osoitteessa ${host}`,
  sourceHosted: (host) =>
    `Transitous, yhteinen palvelu osoitteessa ${host}. Kohteet lähetetään sinne.`,
  downloadedOn: (date) => `, ladattu ${date}`,
  sourceSale: 'Myyntihinnat',
  sourceRent: 'Vuokrat',
  sourcePriceDetail: (from, to, downloaded) =>
    `Tilastokeskus, keskiarvot vuosilta ${from}–${to}${downloaded}`,
  sourceNature: 'Asutus, viheralueet, metsät, järvet',
  sourceNatureDetail: (downloaded) => `Syke, Corine-maanpeite 2024${downloaded}`,
  sourceShops: 'Kaupat, koulut, päiväkodit, terveys',
  sourceShopsDetail: (downloaded) => `Tampereen kaupunki ja OpenStreetMap${downloaded}`,
  sourceSports: 'Uimarannat, uimahallit, ladut, kuntoradat, ulkokuntosalit',
  sourceSportsDetail: (downloaded) => `Lipas.fi, Jyväskylän yliopisto${downloaded}`,
  sourceLines: 'Kartan linjat ja pysäkit',
  sourceLinesDetail: (from, to, downloaded) =>
    `Nysse ja Fintraffic, aikataulu ${from} – ${to}${downloaded}`,
  sourceBaseMap: 'Taustakartta',
  sourceBaseMapDetail: (host) => `OpenFreeMap osoitteesta ${host}, ladataan karttaa siirrettäessä`,
  sourceNatureMaps: 'Luonto- ja viherpeitekartat',
  sourceNatureMapsDetail: 'Syke ja Tampereen kaupunki, ladataan kun taso on näkyvissä',

  manage: 'Hallitse',
  saveName: 'Tallenna',
  rename: 'Nimeä uudelleen',
  deleteSaved: 'Poista',
  exportOne: 'Vie',
  exportAll: 'Vie kaikki',
  importFile: 'Tuo',
  notSaved: 'Selain ei tallentanut viimeisintä muutosta. Se katoaa, kun sivu ladataan uudelleen.',
  switchers: {
    profiles: {
      label: 'Profiili',
      firstName: 'Oma profiili',
      name: 'Profiilin nimi',
      manage: 'Hallitse profiileja',
      add: 'Tallenna uutena',
      all: 'Profiilit',
      confirmDelete: (name) => `Poistetaanko profiili ”${name}”?`,
      note: 'Profiilissa ovat kohteesi ja se, mikä on tärkeää. Muutokset tallentuvat valittuun profiiliin; ”Tallenna uutena” aloittaa sen kopiosta. Viedyistä tiedostoista näkee, missä kohteesi ovat.',
      nothingInFile: 'Tiedostosta ei löytynyt profiileja.',
      imported: (added, known) =>
        `${counted(added, 'profiili', 'profiilia')} lisätty${known > 0 ? `, ${known} oli jo ennestään` : ''}.`,
    },
    homeLists: {
      label: 'Lista',
      firstName: 'Omat asunnot',
      name: 'Listan nimi',
      manage: 'Hallitse listoja',
      add: 'Uusi lista',
      all: 'Asuntolistat',
      confirmDelete: (name) => `Poistetaanko lista ”${name}” ja sen asunnot?`,
      note: 'Kopioidut ilmoitukset lisätään valittuun listaan. Vietyihin tiedostoihin tulevat myös arviosi ja muistiinpanosi.',
      nothingInFile: 'Tiedostosta ei löytynyt asuntolistoja.',
      imported: (added, known) =>
        `${counted(added, 'lista', 'listaa')} lisätty${known > 0 ? `, ${known} oli jo ennestään` : ''}.`,
    },
  },

  homes: 'Omat asunnot',
  ratings: { yes: 'Kyllä', maybe: 'Ehkä', no: 'Ei' },
  rated: { yes: 'arvio: kyllä', maybe: 'arvio: ehkä', no: 'arvio: ei, ei sijoitusta' },
  ratingOf: (address) => `Oma arvio: ${address}`,
  noteOn: (address) => `Oma muistiinpano: ${address}`,
  notePlaceholder: 'Oma muistiinpano',
  show: 'Näytä',
  ratingFilters: {
    all: 'Kaikki asunnot',
    'without-no': 'Kaikki paitsi ”ei”',
    liked: 'Vain ”kyllä” ja ”ehkä”',
  },
  homesShown: (shown, all) => `Näytetään ${shown}/${all} asuntoa.`,
  homesUnsure: (count) =>
    count === 1
      ? 'Yhdestä niistä puuttuu rajattu tieto, eikä se ehkä sovi.'
      : `${count} niistä on vailla rajattua tietoa, eivätkä ne ehkä sovi.`,
  clearFilters: 'Tyhjennä rajaukset',
  from: 'vähintään',
  to: 'enintään',
  filterPrice: { sale: 'Hinta, €', rent: 'Vuokra, €' },
  filterArea: 'Koko, m²',
  withinReach: (minutes, places, arriveBy, time, date) => {
    const place = arriveBy
      ? places > 1
        ? 'molempiin paikkoihin'
        : 'valittuun paikkaan'
      : places > 1
        ? 'molemmista paikoista'
        : 'valitusta paikasta';
    return `Enintään ${minutes} min ${place}, ${arriveBy ? 'perillä viimeistään' : 'lähtö'} ${date} klo ${time}`;
  },
  reachNeedsPlace: 'Matka-ajan päässä: sulje ensin tämä paneeli ja valitse paikka kartalta',
  reachLoading: 'Matka-ajan päässä: lasketaan matka-aikoja…',
  reachFailed: 'Matka-ajan päässä: matka-aikoja ei nyt ole, ks. ”Matka-aika”',
  reachFact: (time, places) =>
    `Matka-aikakartta: ${time}${places > 1 ? ', pidempi kahdesta paikasta' : ''}`,
  reachHint:
    'Matka-aika asunnon ja matka-aikakartalle valitun paikan välillä; kahdesta paikasta pidempi.',
  addHome: 'Lisää asunto',
  editHome: 'Muokkaa',
  editHomeNote:
    'Jos liität ilmoituksen uudelleen, sen tiedot voivat palautua. Jos muutat linkittömän asunnon hintaa tai kokoa, sen ilmoitus lisätään silloin uutena asuntona.',
  homeRepeated: (address) => `Tämä asunto on jo listalla: ${address}.`,
  forRent: 'Vuokrattavana',
  forSale: 'Myynnissä',
  housingTypes: {
    flat: 'Kerrostalo',
    terraced: 'Rivitalo',
    'semi-detached': 'Paritalo',
    detached: 'Omakotitalo',
    other: 'Muu tai ei tiedossa',
  },
  importHint:
    'Kopioi kokonainen ilmoitussivu Vuokraovesta, Etuovesta tai Oikotieltä ja liitä se tähän. Lisää muut sivut samalla tavalla.',
  importLabel: 'Kopioidut ilmoitukset',
  importButton: 'Lisää asunnot',
  importCsv: 'Tuo CSV',
  exportCsv: 'Vie CSV',
  csvHint:
    'Lisää asunnot CSV-muotoon tallennetusta taulukosta. Taulukossa on oltava sarake "address"; muut sarakkeet näet viedystä tiedostosta.',
  exportCsvHint:
    'Tallentaa listan kaikki asunnot arvioineen ja muistiinpanoineen taulukkolaskentaa varten. Tuo tiedosto takaisin, niin muutoksesi tulevat mukaan.',
  csvNone: 'Tiedostosta ei löytynyt asuntoja. Siinä on oltava sarake "address".',
  csvFailed: 'Tiedostoa ei voitu lukea.',
  csvVerdicts: (count) =>
    `Tiedostossa on eri arvio tai muistiinpano ${count === 1 ? 'yhdelle listan asunnolle' : `${count} listan asunnolle`}. Korvataanko omasi tiedoston tiedoilla? ”Peruuta” säilyttää omasi ja tuo muut tiedot.`,
  csvResult: ({ added, updated, same, skipped, unread }) =>
    [
      `${counted(added, 'asunto', 'asuntoa')} lisätty`,
      ...(updated > 0 ? [`, ${updated} päivitetty`] : []),
      ...(same > 0 ? [`, ${same} oli jo ennestään`] : []),
      '.',
      ...(skipped > 0
        ? [` ${counted(skipped, 'rivi', 'riviä')} ilman osoitetta jätettiin pois.`]
        : []),
      ...(unread > 0
        ? [` ${counted(unread, 'arvo', 'arvoa')} jäi tyhjäksi, koska sisältöä ei ymmärretty.`]
        : []),
    ].join(''),
  importNone:
    'Tekstistä ei löytynyt ilmoituksia. Vuokraoven, Etuoven ja Oikotien hakutulossivuja voidaan lukea.',
  importResult: (added, known) =>
    `${counted(added, 'asunto', 'asuntoa')} lisätty${known > 0 ? `, ${known} oli jo ennestään` : ''}.`,
  switchedToKind: {
    sale: 'Pisteet lasketaan nyt myyntihinnoista.',
    rent: 'Pisteet lasketaan nyt vuokrista.',
  },
  homesNeedKind: {
    sale: 'Myynnissä olevilla asunnoilla ei nyt ole pisteitä, koska pisteet lasketaan vuokraamista varten.',
    rent: 'Vuokra-asunnoilla ei nyt ole pisteitä, koska pisteet lasketaan ostamista varten.',
  },
  scoreForKind: { sale: 'Pisteytä ostamista varten', rent: 'Pisteytä vuokraamista varten' },
  rightOfOccupancy: 'luultavasti asumisoikeus',
  occupancy: 'asumisoikeus',
  occupancyNote:
    'Alle 800 €/m² maksavia asuntoja pidetään asumisoikeusasuntoina. Niiden ilmoituksissa on vain asumisoikeusmaksu, ei kuukausittaista vastiketta, joten ne eivät saa sijoitusta, kun hinta vaikuttaa pisteisiin.',
  findingAddresses: (left) => `Haetaan ${counted(left, 'osoitetta', 'osoitetta')}…`,
  addressSearchFailed:
    'Osoitehaku ei vastaa. Käynnistä reititysmoottorisi, ja aja sen tuonti uudelleen päivityksen jälkeen (ks. README.md).',
  noAddressSearch:
    'Osoitteita ei haeta ilman omaa reititysmoottoria. Aseta kukin asunto kartalle itse.',
  homesNote:
    'Asunnon pisteisiin vaikuttavat sen oma hinta sekä sen lähiympäristön, noin 200 metrin levyisen alueen, matka-ajat ja kävelymatkat.',
  homesRanked: (ranked, all) => `${ranked}/${all} järjestyksessä`,
  homeRank: (rank, all) => `sija ${rank}, asuntoja ${all}`,
  rankAndRange: (rank, from, to) => (from === to ? String(rank) : `${rank} (${from}–${to})`),
  rankRangeNote:
    'Väli, kuten 1–4, kertoo, miten sijoitus muuttuu, kun mitä tahansa yhtä painoa muutetaan pykälän verran. Jos väliä ei ole, sijoitus ei muutu.',
  homeLine: (rank, facts) => `Myös täällä: ${rank}${facts}`,
  rankPrefix: (rank) => `sija ${rank} · `,
  euros: (price) => `${number(price)} €`,
  eurosAMonth: (price) =>
    `${number(price, { minimumFractionDigits: Number.isInteger(price) ? 0 : 2 })} €/kk`,
  squareMetres: (area) => `${number(area)} m²`,
  builtIn: (year) => `valmistunut ${year}`,
  freeNow: 'heti vapaa',
  freeFrom: (date) => `vapautuu ${date}`,
  streetOnly: 'vain katu',
  streetOnlyNote: 'Rakennusta ei löytynyt, joten asunto on katunsa keskikohdassa.',
  openTable: 'Taulukko: muokkaa ja vertaa',
  closeTable: 'Sulje taulukko',
  columns: {
    rank: '#',
    score: 'Pisteet',
    rating: 'Arvio',
    note: 'Muistiinpano',
    address: 'Osoite',
    price: '€',
    area: 'm²',
    perM2: '€/m²',
    aboveArea: 'vrt. alue',
    rooms: 'Huoneita',
    floor: 'Kerros',
    year: 'Valmistunut',
    free: 'Vapautuu',
    reach: 'Valittu paikka',
  },
  aboveAreaHint:
    'Verrattuna yhtä monen huoneen asuntojen keskimääräiseen neliöhintaan postinumeroalueella. Myynti-ilmoituksista ei selviä kuukausittainen vastike. Vuokrissa keskiarvo on se, mitä vapaarahoitteisten asuntojen vuokralaiset maksoivat viimeisinä tilastovuosina. Jos keskiarvoa ei ole julkaistu, se on arvioitu.',
  signedPercent: (share) => {
    const percent = Math.round(share * 100);
    return `${percent > 0 ? '+' : percent < 0 ? '−' : ''}${Math.abs(percent)} %`;
  },
  noValue: '–',
  now: 'heti',
  removeHomeAt: (address) => `Poista ${address}`,
  onFloor: (floor) => `kerros ${floor}`,
  notOnMap: 'ei kartalla',
  notOnMapNote: 'Osoitetta ei löytynyt. Aseta asunto kartalle, niin se saa pisteet.',
  outsideHomes: 'ei asuinalueella',
  setOnMap: 'Aseta kartalle',
  moveOnMap: 'Siirrä kartalla',
  clickHome: (address) => `Napsauta kartalla kohtaa, jossa on ${address}.`,
  cancel: 'Peruuta',
  openAd: 'Avaa ilmoitus',
  removeAllHomes: 'Poista kaikki asunnot',
  confirmRemoveAll: (count) =>
    count === 1 ? 'Poistetaanko listan ainoa asunto?' : `Poistetaanko kaikki ${count} asuntoa?`,
  areaAverage: (price) => `alueen keskiarvo ${price}`,
  noAreaAverage: 'alueen keskiarvo ei tiedossa',

  transitTitle: 'Joukkoliikenne',
  transitLines: 'Linjat',
  transitStops: 'Pysäkit (näkyvät lähennettäessä)',
  modes: { tram: 'Ratikka', bus: 'Bussi', train: 'Juna' },
  lineNumbersLabel: 'Vain nämä linjat',
  lineNumbersPlaceholder: 'esimerkiksi 1, 8A, M',
  unknownLines: (numbers) => `Linjaa ei ole: ${numbers}`,
  selectedLine: (number, name) => `Linja ${number}: ${name}`,
  clearSelection: 'Poista valinta',
  linesHere: 'Linjat tässä',
  stopDetails: (code, zone) => `Pysäkki ${code}, vyöhyke ${zone}`,
  trainStation: 'Rautatieasema. Vain lähijunat näytetään.',
  noLinesAtStop: 'Ei linjoja nykyisessä aikataulussa.',
  feedValidity: (from, to) => `Bussien ja ratikan aikataulu on voimassa ${from} – ${to}.`,
  feedNotCurrent: 'Se ei kata tätä päivää; päivitä se komennolla "npm run data".',
  transitFailed:
    'Joukkoliikenteen tietoja ei voitu ladata. Suorita komento "npm run data" ja lataa sivu uudelleen.',
};
