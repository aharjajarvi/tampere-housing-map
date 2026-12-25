import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import { baseMap } from './config';

/** The text for a spot on the map, or null for none. */
type Describe = (event: MapMouseEvent) => string | null;

/** A box next to the pointer, with one paragraph from each source that has something to say. */
export class Readout {
  readonly #box = document.createElement('div');
  readonly #sources: Describe[] = [];

  constructor(map: MapLibreMap) {
    const box = this.#box;
    box.className = 'readout';
    box.hidden = true;
    map.getContainer().append(box);

    map.on('mousemove', (event) => {
      const { point } = event;
      const texts = this.#sources.map((source) => source(event)).filter((text) => text !== null);
      // Lakes have travel times and postal codes too, but nobody can live there.
      box.hidden = texts.length === 0 || isWater(map, event);
      if (box.hidden) return;
      box.textContent = texts.join('\n');
      // Keep clear of the pointer, and inside the map near its edges.
      const { clientWidth, clientHeight } = map.getContainer();
      const x = point.x + 14 + box.offsetWidth > clientWidth ? -14 - box.offsetWidth : 14;
      const y = point.y + 14 + box.offsetHeight > clientHeight ? -14 - box.offsetHeight : 14;
      box.style.transform = `translate(${point.x + x}px, ${point.y + y}px)`;
    });
    map.on('mouseout', () => this.hide());
    map.on('movestart', () => this.hide());
  }

  add(source: Describe): void {
    this.#sources.push(source);
  }

  /** Hides the box until the pointer moves again. */
  hide(): void {
    this.#box.hidden = true;
  }
}

function isWater(map: MapLibreMap, { point }: MapMouseEvent): boolean {
  const { waterLayerId } = baseMap;
  if (!map.getLayer(waterLayerId)) return false;
  return map.queryRenderedFeatures(point, { layers: [waterLayerId] }).length > 0;
}
