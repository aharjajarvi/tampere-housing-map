import { Map, NavigationControl, ScaleControl, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre cannot locate its own worker once it has been bundled.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { baseMap, defaultView } from '../config';
import { language } from '../language';
import { isNarrow } from '../sheet';
import { strings } from '../strings';
import type { MapView } from '../urlState';

setWorkerUrl(workerUrl);

export function createMap(container: HTMLElement, view: MapView = defaultView): Map {
  const map = new Map({
    container,
    style: baseMap.styleUrl,
    center: view.center,
    zoom: view.zoom,
    // Base map attribution comes from the tile source, overlays add their own.
    // In narrow windows it would cover most of what is left of the map.
    attributionControl: { compact: isNarrow() },
    locale: strings.mapControls,
  });
  map.addControl(new NavigationControl(), 'top-right');
  map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
  if (isNarrow()) setTimeout(() => foldCredits(container), CREDITS_SHOWN_MS);
  return map;
}

/** All credits show at first, and then a button brings them back. */
const CREDITS_SHOWN_MS = 5_000;
function foldCredits(container: HTMLElement): void {
  const credits = container.querySelector('.maplibregl-ctrl-attrib');
  credits?.classList.remove('maplibregl-compact-show');
  credits?.removeAttribute('open');
}

/**
 * The base map prefers English names where there are any. In Finnish it is to show the Finnish
 * ones. Call once the style has loaded.
 */
export function showFinnishNames(
  map: Pick<Map, 'getStyle' | 'getLayoutProperty' | 'setLayoutProperty'>,
): void {
  if (language !== 'fi') return;
  for (const { id, type } of map.getStyle().layers) {
    // MapLibre throws when asked for a property that the type of layer does not have.
    if (type !== 'symbol') continue;
    const text = JSON.stringify(map.getLayoutProperty(id, 'text-field') ?? '');
    if (!text.includes('"name_en"')) continue;
    map.setLayoutProperty(id, 'text-field', ['coalesce', ['get', 'name:fi'], ['get', 'name']]);
  }
}

/**
 * Moves the base map's water above its land cover, so that an overlay placed just
 * below the water covers all land and no water. Does nothing if a different base
 * map lacks these layers. Call once the style has loaded.
 */
export function raiseWater(map: Pick<Map, 'getLayer' | 'moveLayer'>): void {
  const { waterLayerId, firstBuiltLayerId } = baseMap;
  if (map.getLayer(waterLayerId) && map.getLayer(firstBuiltLayerId)) {
    map.moveLayer(waterLayerId, firstBuiltLayerId);
  }
}
