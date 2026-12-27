import './style.css';
import { renderAbout } from './about';
import { attributions } from './attributions';
import { addCoverage } from './coverage';
import { StreetWalks, type StopWalks } from './coverage/walks';
import { loadProcessed } from './data';
import { carRoutingBaseUrl, isPackage, routingBaseUrl } from './env';
import { greenCoverOverlay } from './green/cover';
import { landCoverOverlay } from './green/landCover';
import { addGreenShare } from './green/share';
import { parksOverlay } from './green/parks';
import type { ParkCollection } from './green/types';
import { language } from './language';
import { renderLanguageChoice } from './languageChoice';
import { addListings } from './listings';
import { MotisGeocoder } from './listings/geocode';
import { renderLayerPanel } from './layers/panel';
import { LayerRegistry } from './layers/registry';
import { createMap, raiseWater, showFinnishNames } from './map/createMap';
import { addOriginPicking, Origins, renderOriginPanel } from './origin';
import { addPrices, loadPriceData } from './prices';
import { Readout } from './readout';
import {
  createRoutingProvider,
  createTripProvider,
  createWalkProvider,
  describeServer,
} from './routing/create';
import { MotisPlaceSearch } from './routing/placeSearch';
import { MotisStreetProvider } from './routing/MotisStreetProvider';
import type { Vehicle } from './routing/types';
import { addScore, loadScoreCells, type AreaScore } from './score';
import type { Fetched } from './score/sources';
import { addServices } from './services';
import { addSports } from './sports';
import type { SportCollection } from './sports/types';
import type { ServiceCollection } from './services/types';
import { strings } from './strings';
import { addTransit } from './transit';
import { loadTransitData } from './transit/data';
import { formatUrlState, parseUrlState } from './urlState';

function element(id: string): HTMLElement {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found;
}

function showStatus(message: string): void {
  const status = element('status');
  status.textContent = message;
  status.hidden = false;
}

const fromUrl = parseUrlState(location.hash);
// Opening another bookmark in the same tab changes only the hash.
window.addEventListener('hashchange', () => location.reload());

document.documentElement.lang = language;
document.title = strings.appTitle;
renderLanguageChoice(element('language-panel'), () => location.reload());
element('travel-title').textContent = strings.coverageTitle;
element('layer-title').textContent = strings.layerPanelTitle;
element('transit-title').textContent = strings.transitTitle;

const registry = new LayerRegistry(fromUrl.visibleLayers);
renderLayerPanel(element('layer-panel'), registry);

const scoreToggle = element('score-toggle').querySelector('button');
if (!scoreToggle) throw new Error('Missing score button');
scoreToggle.textContent = strings.findPlaces;

const origins = new Origins();
renderOriginPanel(element('origin-panel'), origins);

const transitData = loadTransitData().catch((error: unknown) => {
  console.error(error);
  showStatus(strings.transitFailed);
  return null;
});

const parkData = loadProcessed<ParkCollection>('green/parks.geojson').catch((error: unknown) => {
  console.error(error);
  showStatus(strings.parksFailed);
  return null;
});

// Only from an engine of one's own. Without the file, walks are estimated as before.
const walkProvider = createWalkProvider(routingBaseUrl);
const streetWalks =
  walkProvider &&
  loadProcessed<StopWalks>('transit/walks.json')
    .then((file) => new StreetWalks(file, walkProvider))
    .catch((error: unknown) => {
      console.warn(error);
      return null;
    });

const serviceData = loadProcessed<ServiceCollection>('services/places.geojson').catch(
  (error: unknown) => {
    console.error(error);
    showStatus(strings.servicesFailed);
    return null;
  },
);

const sportData = loadProcessed<SportCollection>('sports/places.geojson').catch(
  (error: unknown) => {
    console.error(error);
    showStatus(strings.sportsFailed);
    return null;
  },
);

const priceData = loadPriceData().catch((error: unknown) => {
  console.error(error);
  showStatus(strings.pricesFailed);
  return null;
});

// Addresses go only to an engine of one's own, which also gives the walks to what is nearby.
const ownEngine = [routingBaseUrl, carRoutingBaseUrl].find(
  (url) => url !== null && describeServer(url).place !== 'hosted',
);
const scoreCells = loadScoreCells(ownEngine !== undefined).catch((error: unknown) => {
  console.error(error);
  showStatus(strings.scoreFailed);
  return null;
});

// Only for showing dates, so the app works without it.
const manifest = loadProcessed<Fetched>('manifest.json').catch((error: unknown): Fetched => {
  console.warn(error);
  return {};
});

const map = createMap(element('map'), fromUrl.view);
let styleLoaded = false;
map.on('error', ({ error }) => {
  console.error(error);
  // Later errors are usually single tiles, which do not make the map unusable.
  if (!styleLoaded) showStatus(strings.baseMapFailed);
});
await map.once('style.load');
styleLoaded = true;
raiseWater(map);
showFinnishNames(map);
registry.attach(map);
let score: AreaScore | null = null;
// With the score open, clicks show the points of a place instead.
addOriginPicking(map, registry, origins, () => score?.isOpen ?? false);
if (fromUrl.origin) origins.first.set(fromUrl.origin);
if (fromUrl.second) origins.second.set(fromUrl.second);

// Overlays are drawn in this order, so areas come before lines and stops.
const [transit, parks, prices, cells, services, sports] = await Promise.all([
  transitData,
  parkData,
  priceData,
  scoreCells,
  serviceData,
  sportData,
]);
const readout = new Readout(map, element('panel'));
const provider = createRoutingProvider(routingBaseUrl);
const walks = await streetWalks;
const server = describeServer(routingBaseUrl);
const about = renderAbout(element('about-panel'), {
  validTo: transit?.meta.validTo ?? null,
  isHosted: server.place === 'hosted',
  isPackage,
});
registry.register(landCoverOverlay());
registry.register(greenCoverOverlay());
addGreenShare(map, registry, readout, () => showStatus(strings.greenShareFailed));
if (prices) addPrices(map, registry, readout, origins.first, prices);
if (transit && prices && cells) {
  score = addScore(map, registry, {
    container: element('score-panel'),
    toggle: scoreToggle,
    readout,
    provider,
    walks,
    streetProviders:
      carRoutingBaseUrl === null
        ? null
        : {
            bike: streetProvider(carRoutingBaseUrl, 'bike'),
            car: streetProvider(carRoutingBaseUrl, 'car'),
          },
    tripProvider: createTripProvider(routingBaseUrl),
    search: ownEngine ? new MotisPlaceSearch(ownEngine) : null,
    menu: element('panel'),
    server,
    carServer: carRoutingBaseUrl === null ? null : describeServer(carRoutingBaseUrl),
    fetched: await manifest,
    onSources: about.showSources,
    feed: transit.meta,
    prices,
    cells: cells.cells,
    isAlongStreets: cells.isAlongStreets,
    hasRides: cells.hasRides,
    onToggle() {
      origins.setAdding(false);
      renderLayerPanel(element('layer-panel'), registry);
    },
  });
}
if (parks) registry.register(parksOverlay(map, parks));
function streetProvider(baseUrl: string, vehicle: Vehicle): MotisStreetProvider {
  return new MotisStreetProvider({
    baseUrl,
    vehicle,
    attribution: attributions.openStreetMapRoads,
  });
}
/** On top of all else, so call this last. */
function showServices(): void {
  if (sports) addSports(map, registry, sports, (position) => origins.first.set(position));
  if (services) addServices(map, registry, services, (position) => origins.first.set(position));
  renderLayerPanel(element('layer-panel'), registry);
}
if (!transit) showServices();
else {
  const coverage = addCoverage(map, registry, {
    panelContainer: element('coverage-panel'),
    origins,
    readout,
    provider,
    walks,
    canSample: server.place !== 'hosted',
    source: [
      strings.coverageSource(server.host, server.place === 'hosted'),
      ...(walkProvider && !walks ? [strings.walksEstimated] : []),
    ].join('. '),
    feed: transit.meta,
    initial: fromUrl.settings,
    onSettings: saveSoon,
  });
  if (score) {
    const geocoder = ownEngine ? new MotisGeocoder(ownEngine) : null;
    addListings(map, readout, score, geocoder, coverage);
  }
  addTransit(map, registry, element('transit-panel'), transit, (position) =>
    origins.first.set(position),
  );

  showServices();

  // Browsers limit how often the address may change, so wait for a pause.
  let timer: ReturnType<typeof setTimeout> | undefined;
  function saveSoon(): void {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const state = formatUrlState({
        view: { center: map.getCenter().toArray(), zoom: map.getZoom() },
        origin: origins.first.position,
        second: origins.second.position,
        settings: coverage.settings,
        // The score's panel starts closed, so save what closing it would bring back.
        visibleLayers: registry.states
          .filter(({ overlay }) => overlay.isListed ?? true)
          .filter(({ overlay, visible }) => visible || score?.suspended.has(overlay.id))
          .map(({ overlay }) => overlay.id),
      });
      // Unlike setting location.hash, this adds no history entry and no event.
      history.replaceState(null, '', state);
    }, 300);
  }
  map.on('moveend', saveSoon);
  origins.first.onChange(saveSoon);
  origins.second.onChange(saveSoon);
  registry.onChange(saveSoon);
}
