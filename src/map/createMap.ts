import { Map, NavigationControl, ScaleControl, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
// MapLibre cannot locate its own worker once it has been bundled.
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { baseMap, defaultView } from '../config';
import type { MapView } from '../urlState';

setWorkerUrl(workerUrl);

export function createMap(container: HTMLElement, view: MapView = defaultView): Map {
  const map = new Map({
    container,
    style: baseMap.styleUrl,
    center: view.center,
    zoom: view.zoom,
    // Base map attribution comes from the tile source, overlays add their own.
    attributionControl: { compact: false },
  });
  map.addControl(new NavigationControl(), 'top-right');
  map.addControl(new ScaleControl({ unit: 'metric' }), 'bottom-left');
  return map;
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
