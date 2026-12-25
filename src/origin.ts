import { Marker, type Map as MapLibreMap } from 'maplibre-gl';
import type { LonLat } from './geo';
import type { LayerRegistry } from './layers/registry';
import { strings } from './strings';

type Listener = (origin: LonLat | null) => void;

/** The spot travel times are measured from. */
export class Origin {
  #position: LonLat | null = null;
  readonly #listeners: Listener[] = [];

  get position(): LonLat | null {
    return this.#position;
  }

  set(position: LonLat | null): void {
    this.#position = position;
    for (const listener of this.#listeners) listener(position);
  }

  onChange(listener: Listener): void {
    this.#listeners.push(listener);
  }
}

/**
 * Sets the origin by clicking an empty spot, unless paused, and shows it as a
 * draggable marker.
 */
export function addOriginPicking(
  map: MapLibreMap,
  registry: LayerRegistry,
  origin: Origin,
  isPaused: () => boolean = () => false,
): void {
  const marker = new Marker({ color: '#222', draggable: true });
  const element = marker.getElement();
  element.title = strings.originMarker;

  origin.onChange((position) => {
    if (position) marker.setLngLat(position).addTo(map);
    else marker.remove();
  });
  marker.on('dragend', () => origin.set(marker.getLngLat().toArray()));

  map.on('click', (event) => {
    if (isPaused()) return;
    const { target } = event.originalEvent;
    if (target instanceof Node && element.contains(target)) return;
    // This click closes the popup; it should not also move the origin.
    if (map.getContainer().querySelector('.maplibregl-popup')) return;
    if (registry.isClickable(event.point)) return;
    origin.set(event.lngLat.wrap().toArray());
  });
}

/** Fills `container` with the current origin, or how to choose one. */
export function renderOriginPanel(container: HTMLElement, origin: Origin): void {
  const title = document.createElement('h2');
  title.textContent = strings.originTitle;
  const text = document.createElement('p');
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.textContent = strings.clearOrigin;
  clear.addEventListener('click', () => origin.set(null));
  container.replaceChildren(title, text, clear);

  const show: Listener = (position) => {
    text.textContent = position
      ? strings.originAt(position[1].toFixed(4), position[0].toFixed(4))
      : strings.noOrigin;
    clear.hidden = position === null;
  };
  origin.onChange(show);
  show(origin.position);
}
