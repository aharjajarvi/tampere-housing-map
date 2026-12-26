import { Marker, type Map as MapLibreMap } from 'maplibre-gl';
import { originColors } from './config';
import type { LonLat } from './geo';
import type { LayerRegistry } from './layers/registry';
import { isClosingPopup } from './map/popup';
import { strings } from './strings';

type Listener = (origin: LonLat | null) => void;

/** A spot travel times are measured from. */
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

/** The chosen place, and optionally a second one that has to be in reach too (FR-3.10). */
export class Origins {
  readonly first = new Origin();
  /** Never set while the first is not. */
  readonly second = new Origin();
  #isAdding = false;
  readonly #listeners: (() => void)[] = [];

  /** Whether the next click on the map sets the second place. */
  get isAdding(): boolean {
    return this.#isAdding;
  }

  setAdding(isAdding: boolean): void {
    if (isAdding === this.#isAdding) return;
    this.#isAdding = isAdding;
    for (const listener of this.#listeners) listener();
  }

  onAdding(listener: () => void): void {
    this.#listeners.push(listener);
  }

  /** Without the first place, the second takes over. */
  removeFirst(): void {
    this.setAdding(false);
    const { position } = this.second;
    this.second.set(null);
    this.first.set(position);
  }
}

/**
 * Sets a place by clicking an empty spot, unless paused, and shows the places as
 * draggable markers.
 */
export function addOriginPicking(
  map: MapLibreMap,
  registry: LayerRegistry,
  origins: Origins,
  isPaused: () => boolean = () => false,
): void {
  const { first, second } = origins;
  const markers = [first, second].map((origin, index) => {
    const marker = new Marker({ color: originColors[index] ?? '', draggable: true });
    const element = marker.getElement();
    element.classList.add('origin-marker');
    origin.onChange((position) => {
      if (position) marker.setLngLat(position).addTo(map);
      else marker.remove();
    });
    marker.on('dragend', () => origin.set(marker.getLngLat().toArray()));
    return element;
  });
  const showNumbers = () => {
    const areTwo = second.position !== null;
    for (const [index, element] of markers.entries()) {
      element.title = areTwo ? strings.originNumber(index + 1) : strings.originMarker;
      if (areTwo) element.dataset.number = String(index + 1);
      else delete element.dataset.number;
    }
  };
  second.onChange(showNumbers);
  showNumbers();

  origins.onAdding(() => {
    // The second place can be on top of a line or stop.
    registry.areClicksPaused = origins.isAdding;
    map.getCanvasContainer().classList.toggle('picking', origins.isAdding);
  });
  document.addEventListener('keydown', ({ key }) => {
    if (key === 'Escape') origins.setAdding(false);
  });

  map.on('click', (event) => {
    if (isPaused()) return;
    const { target } = event.originalEvent;
    if (target instanceof Node && markers.some((element) => element.contains(target))) return;
    if (origins.isAdding) {
      // Other handlers of this same click must still see that clicks are paused.
      setTimeout(() => origins.setAdding(false));
      second.set(event.lngLat.wrap().toArray());
      return;
    }
    // This click closes the popup; it should not also move the origin.
    if (isClosingPopup(map.getContainer())) return;
    if (registry.isClickable(event.point)) return;
    first.set(event.lngLat.wrap().toArray());
  });
}

/** Fills `container` with the chosen places, or how to choose one. */
export function renderOriginPanel(container: HTMLElement, origins: Origins): void {
  const { first, second } = origins;
  const none = document.createElement('p');
  none.textContent = strings.noOrigin;
  const rows = [
    originRow(1, () => origins.removeFirst()),
    originRow(2, () => second.set(null)),
  ] as const;
  const hint = document.createElement('p');
  hint.className = 'note';
  const add = document.createElement('button');
  add.type = 'button';
  add.addEventListener('click', () => origins.setAdding(!origins.isAdding));
  container.replaceChildren(none, ...rows.map(({ element }) => element), hint, add);

  const show = () => {
    const areTwo = second.position !== null;
    none.hidden = first.position !== null;
    rows[0].show(first.position, areTwo);
    rows[1].show(second.position, areTwo);
    add.hidden = first.position === null || areTwo;
    add.textContent = origins.isAdding ? strings.cancelSecondOrigin : strings.addSecondOrigin;
    hint.textContent = origins.isAdding ? strings.pickSecondOrigin : strings.bothOrigins;
    hint.hidden = !(origins.isAdding || areTwo);
  };
  first.onChange(show);
  second.onChange(show);
  origins.onAdding(show);
  show();
}

function originRow(number: number, onRemove: () => void) {
  const element = document.createElement('div');
  element.className = 'origin-row';
  const badge = document.createElement('span');
  badge.className = 'origin-badge';
  badge.textContent = String(number);
  badge.style.background = originColors[number - 1] ?? '';
  const text = document.createElement('p');
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.textContent = strings.clearOrigin;
  remove.addEventListener('click', onRemove);
  element.append(badge, text, remove);
  return {
    element,
    show(position: LonLat | null, isNumbered: boolean): void {
      element.hidden = position === null;
      badge.hidden = !isNumbered;
      remove.setAttribute(
        'aria-label',
        isNumbered ? strings.clearOriginNumber(number) : strings.clearOrigin,
      );
      if (!position) return;
      const [lon, lat] = position;
      text.textContent = strings.originAt(lat.toFixed(4), lon.toFixed(4));
    },
  };
}
