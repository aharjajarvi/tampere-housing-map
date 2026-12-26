import { Popup, type LngLatLike, type Map as MapLibreMap } from 'maplibre-gl';

let latest: Popup | null = null;

/** Opens an information box. The next click on the map closes it. */
export function openPopup(map: MapLibreMap, at: LngLatLike, content: HTMLElement): Popup {
  latest = new Popup({ maxWidth: '280px' }).setLngLat(at).setDOMContent(content).addTo(map);
  return latest;
}

export function closePopup(): void {
  latest?.remove();
  latest = null;
}

/**
 * Whether a click on the map is only meant to close a box. One that has moved out of view closes
 * too, but the click still does what the user expects of it.
 */
export function isClosingPopup(mapContainer: HTMLElement): boolean {
  const popup = mapContainer.querySelector('.maplibregl-popup');
  if (!popup) return false;
  const box = popup.getBoundingClientRect();
  const view = mapContainer.getBoundingClientRect();
  return (
    box.right > view.left && box.left < view.right && box.bottom > view.top && box.top < view.bottom
  );
}
