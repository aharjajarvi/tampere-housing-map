import './style.css';
import { attributions } from './config';
import { addCoverage } from './coverage';
import { loadProcessed } from './data';
import { routingBaseUrl } from './env';
import { greenCoverOverlay } from './green/cover';
import { landCoverOverlay } from './green/landCover';
import { parksOverlay } from './green/parks';
import type { ParkCollection } from './green/types';
import { renderLayerPanel } from './layers/panel';
import { LayerRegistry } from './layers/registry';
import { createMap, raiseWater } from './map/createMap';
import { addOriginPicking, Origin, renderOriginPanel } from './origin';
import { addPrices, loadPriceData } from './prices';
import { Readout } from './readout';
import { MotisProvider } from './routing/MotisProvider';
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

const registry = new LayerRegistry(fromUrl.visibleLayers);
renderLayerPanel(element('layer-panel'), registry);

const origin = new Origin();
renderOriginPanel(element('origin-panel'), origin);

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

const priceData = loadPriceData().catch((error: unknown) => {
  console.error(error);
  showStatus(strings.pricesFailed);
  return null;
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
registry.attach(map);
addOriginPicking(map, registry, origin);
if (fromUrl.origin) origin.set(fromUrl.origin);

// Overlays are drawn in this order, so areas come before lines and stops.
const [transit, parks, prices] = await Promise.all([transitData, parkData, priceData]);
const readout = new Readout(map);
registry.register(landCoverOverlay());
registry.register(greenCoverOverlay());
if (prices) addPrices(map, registry, readout, origin, prices);
if (parks) registry.register(parksOverlay(map, parks));
renderLayerPanel(element('layer-panel'), registry);
if (transit) {
  const provider = new MotisProvider({
    baseUrl: routingBaseUrl,
    attribution: attributions.transitous,
  });
  const coverage = addCoverage(map, registry, {
    panelContainer: element('coverage-panel'),
    origin,
    readout,
    provider,
    feed: transit.meta,
    initial: fromUrl.settings,
    onSettings: saveSoon,
  });
  addTransit(map, registry, element('transit-panel'), transit, (position) => origin.set(position));
  renderLayerPanel(element('layer-panel'), registry);

  // Browsers limit how often the address may change, so wait for a pause.
  let timer: ReturnType<typeof setTimeout> | undefined;
  function saveSoon(): void {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const state = formatUrlState({
        view: { center: map.getCenter().toArray(), zoom: map.getZoom() },
        origin: origin.position,
        settings: coverage.settings,
        visibleLayers: registry.states.filter((s) => s.visible).map((s) => s.overlay.id),
      });
      // Unlike setting location.hash, this adds no history entry and no event.
      history.replaceState(null, '', state);
    }, 300);
  }
  map.on('moveend', saveSoon);
  origin.onChange(saveSoon);
  registry.onChange(saveSoon);
}
