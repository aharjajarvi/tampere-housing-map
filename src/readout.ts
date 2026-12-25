import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import { baseMap } from './config';

/** The text or element for a spot on the map, or null for none. */
type Describe = (event: MapMouseEvent) => string | HTMLElement | null;

/** A box next to the pointer, with one paragraph from each source that has something to say. */
export class Readout {
  readonly #box = document.createElement('div');
  readonly #sources: Describe[] = [];
  readonly #exclusive: Describe[] = [];
  /** Something on the right of the map that the box must not go under. */
  panel: HTMLElement | null = null;

  constructor(map: MapLibreMap) {
    const box = this.#box;
    box.className = 'readout';
    box.hidden = true;
    map.getContainer().append(box);

    map.on('mousemove', (event) => {
      const { point } = event;
      const describe = (sources: Describe[]) =>
        sources.map((source) => source(event)).filter((part) => part !== null);
      const only = describe(this.#exclusive);
      const parts = only.length > 0 ? only : describe(this.#sources);
      // Lakes have travel times and postal codes too, but nobody can live there.
      box.hidden = parts.length === 0 || (only.length === 0 && isWater(map, event));
      if (box.hidden) return;
      box.replaceChildren(
        ...parts.map((part) => {
          if (typeof part !== 'string') return part;
          const text = document.createElement('div');
          text.textContent = part;
          return text;
        }),
      );
      // Keep clear of the pointer, and inside the map near its edges.
      const { clientWidth, clientHeight } = map.getContainer();
      const { left } = map.getContainer().getBoundingClientRect();
      const right = this.panel ? this.panel.getBoundingClientRect().left - left : clientWidth;
      const x = point.x + 14 + box.offsetWidth > right ? -14 - box.offsetWidth : 14;
      const y = point.y + 14 + box.offsetHeight > clientHeight ? -14 - box.offsetHeight : 14;
      box.style.transform = `translate(${Math.max(0, point.x + x)}px, ${Math.max(0, point.y + y)}px)`;
    });
    map.on('mouseout', () => this.hide());
    map.on('movestart', () => this.hide());
  }

  add(source: Describe): void {
    this.#sources.push(source);
  }

  /** While such a source has something to say, the others are not shown. */
  addExclusive(source: Describe): void {
    this.#exclusive.push(source);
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
