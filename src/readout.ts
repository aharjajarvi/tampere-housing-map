import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import { baseMap } from './config';
import type { LonLat } from './geo';

/** The text or element for a spot on the map, or null for none. */
type Describe = (event: MapMouseEvent) => string | HTMLElement | null;

/** A box next to the pointer, with one paragraph from each source that has something to say. */
export class Readout {
  readonly #box = document.createElement('div');
  readonly #map: MapLibreMap;
  readonly #menu: HTMLElement | null;
  /** What the box shows now. */
  #event: MapMouseEvent | null = null;
  readonly #sources: Describe[] = [];
  readonly #exclusive: Describe[] = [];
  /** Something on the right of the map that the box must not go under. */
  panel: HTMLElement | null = null;
  /** Lines on the map that belong to what the box tells, and should stay in view. */
  avoid: () => readonly (readonly LonLat[])[] = () => [];

  constructor(map: MapLibreMap, menu: HTMLElement | null = null) {
    this.#menu = menu;
    const box = this.#box;
    box.className = 'readout';
    box.hidden = true;
    map.getContainer().append(box);

    this.#map = map;
    map.on('mousemove', (event) => this.#show(event));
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
    this.#event = null;
    this.#box.hidden = true;
  }

  /** For when there is more to tell of the same spot. Does nothing while the box is hidden. */
  refresh(): void {
    if (this.#event) this.#show(this.#event);
  }

  #show(event: MapMouseEvent): void {
    const box = this.#box;
    const describe = (sources: Describe[]) =>
      sources.map((source) => source(event)).filter((part) => part !== null);
    const only = describe(this.#exclusive);
    const parts = only.length > 0 ? only : describe(this.#sources);
    // Lakes have travel times and postal codes too, but nobody can live there.
    box.hidden = parts.length === 0 || (only.length === 0 && isWater(this.#map, event));
    this.#event = box.hidden ? null : event;
    if (box.hidden) return;
    box.replaceChildren(
      ...parts.map((part) => {
        if (typeof part !== 'string') return part;
        const text = document.createElement('div');
        text.textContent = part;
        return text;
      }),
    );
    const { clientWidth, clientHeight } = this.#map.getContainer();
    const origin = this.#map.getContainer().getBoundingClientRect();
    const [x, y] = placeBox(
      event.point,
      [box.offsetWidth, box.offsetHeight],
      [
        this.panel ? this.panel.getBoundingClientRect().left - origin.left : clientWidth,
        clientHeight,
      ],
      {
        lines: this.avoid().map((line) => line.map((position) => this.#map.project(position))),
        // It lies on top of the box.
        menu: this.#menu
          ? {
              right: this.#menu.getBoundingClientRect().right - origin.left,
              bottom: this.#menu.getBoundingClientRect().bottom - origin.top,
            }
          : null,
      },
    );
    box.style.transform = `translate(${x}px, ${y}px)`;
  }
}

/** Pixels between the pointer and the box. */
const GAP = 14;
/** Pixels between the spots of a line that are looked at. */
const STEP = 8;
/** Worse than covering any line. */
const UNDER_MENU = 1e6;

interface Spot {
  readonly x: number;
  readonly y: number;
}

/**
 * Where to put a box: clear of the pointer, inside the map where it fits, not under the menu in
 * the top left corner, and over as little of the lines as possible. Below and to the right of
 * the pointer if nothing speaks against it.
 */
export function placeBox(
  pointer: Spot,
  [width, height]: readonly [number, number],
  [mapWidth, mapHeight]: readonly [number, number],
  {
    lines,
    menu,
  }: {
    readonly lines: readonly (readonly Spot[])[];
    readonly menu: { readonly right: number; readonly bottom: number } | null;
  },
): [number, number] {
  const sides = (at: number, size: number, limit: number) => {
    const [after, before] = [at + GAP, at - GAP - size];
    if (after + size > limit) return [Math.max(0, before)];
    return before < 0 ? [after] : [after, before];
  };
  const [columns, rows] = [sides(pointer.x, width, mapWidth), sides(pointer.y, height, mapHeight)];
  const places = columns.flatMap((x) => rows.map((y): [number, number] => [x, y]));
  // Beside the pointer, as far up or down as there is room.
  for (const x of columns) places.push([x, Math.max(0, mapHeight - height)], [x, 0]);
  const spots = lines.flatMap(alongLine);
  const cost = ([x, y]: [number, number]) =>
    spots.filter((spot) => spot.x > x && spot.x < x + width && spot.y > y && spot.y < y + height)
      .length + (menu && x < menu.right && y < menu.bottom ? UNDER_MENU : 0);
  return places.reduce((best, place) => (cost(place) < cost(best) ? place : best));
}

/** Evenly spread, as a line can have few points where it is straight. */
function alongLine(line: readonly Spot[]): Spot[] {
  return line.flatMap((from, index) => {
    const to = line[index + 1];
    if (!to) return [from];
    const count = Math.max(1, Math.floor(Math.hypot(to.x - from.x, to.y - from.y) / STEP));
    return Array.from({ length: count }, (_, part) => ({
      x: from.x + ((to.x - from.x) * part) / count,
      y: from.y + ((to.y - from.y) * part) / count,
    }));
  });
}

function isWater(map: MapLibreMap, { point }: MapMouseEvent): boolean {
  const { waterLayerId } = baseMap;
  if (!map.getLayer(waterLayerId)) return false;
  return map.queryRenderedFeatures(point, { layers: [waterLayerId] }).length > 0;
}
