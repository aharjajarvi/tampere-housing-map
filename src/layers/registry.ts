import type { LayerSpecification, Map as MapLibreMap, PointLike } from 'maplibre-gl';
import { opacityPaint } from './opacity';
import type { Overlay, OverlayState } from './types';

/** The part of the MapLibre map the registry uses. */
export type OverlayMap = Pick<
  MapLibreMap,
  | 'addSource'
  | 'addLayer'
  | 'getLayer'
  | 'setLayoutProperty'
  | 'setPaintProperty'
  | 'on'
  | 'getCanvas'
  | 'queryRenderedFeatures'
>;

/**
 * Holds every overlay with its visibility and opacity, and applies them to the
 * map. Overlays can be registered and changed before the map is ready.
 */
export class LayerRegistry {
  readonly #states = new Map<string, OverlayState>();
  readonly #hovered = new Set<string>();
  readonly #listeners: (() => void)[] = [];
  readonly #initiallyVisible: ReadonlySet<string> | null;
  /** Parts of their opacity that overlays keep for now, by id. */
  readonly #faded = new Map<string, number>();
  #map: OverlayMap | null = null;
  /** While true, clicks do not reach overlays, for example when picking a place. */
  areClicksPaused = false;

  /** With `initiallyVisible`, exactly those overlays start switched on. */
  constructor(initiallyVisible: readonly string[] | null = null) {
    this.#initiallyVisible = initiallyVisible && new Set(initiallyVisible);
  }

  /** Overlays in registration order, which is also the drawing order. */
  get states(): readonly OverlayState[] {
    return [...this.#states.values()];
  }

  register(overlay: Overlay): void {
    if (this.#states.has(overlay.id)) {
      throw new Error(`Overlay "${overlay.id}" is already registered`);
    }
    const state: OverlayState = {
      overlay,
      visible: this.#initiallyVisible?.has(overlay.id) ?? overlay.initiallyVisible ?? true,
      opacity: checkOpacity(overlay.initialOpacity ?? 1),
    };
    // Reject unsupported layers now rather than when the slider is first moved.
    for (const layer of overlay.layers) opacityPaint(layer, state.opacity);
    this.#states.set(overlay.id, state);
    if (this.#map) this.#addToMap(this.#map, state);
  }

  /** Call once, after the map's style has loaded. */
  attach(map: OverlayMap): void {
    if (this.#map) throw new Error('The registry is already attached to a map');
    this.#map = map;
    for (const state of this.#states.values()) this.#addToMap(map, state);
  }

  /** Calls back when an overlay's visibility or opacity changes. */
  onChange(listener: () => void): void {
    this.#listeners.push(listener);
  }

  isVisible(id: string): boolean {
    return this.#states.get(id)?.visible ?? false;
  }

  setVisible(id: string, visible: boolean): void {
    const state = this.#update(id, { visible });
    for (const layer of state.overlay.layers) {
      this.#map?.setLayoutProperty(layer.id, 'visibility', visibility(visible));
    }
  }

  setOpacity(id: string, opacity: number): void {
    this.#applyOpacity(this.#update(id, { opacity: checkOpacity(opacity) }));
  }

  /**
   * Makes an overlay step back for a while: 0 hides it, 1 brings it back. The user's own
   * opacity stays as it is, and nobody is told.
   */
  setFaded(id: string, part: number): void {
    if ((this.#faded.get(id) ?? 1) === part) return;
    this.#faded.set(id, checkOpacity(part));
    const state = this.#states.get(id);
    if (state) this.#applyOpacity(state);
  }

  #applyOpacity({ overlay, opacity }: OverlayState): void {
    const shown = opacity * (this.#faded.get(overlay.id) ?? 1);
    for (const layer of overlay.layers) {
      for (const [property, value] of opacityPaint(layer, shown)) {
        // The property name is only known at run time, so its type is too wide.
        this.#map?.setPaintProperty(layer.id, property as never, value as never);
      }
    }
  }

  /** Whether a click at this point belongs to an overlay. */
  isClickable(point: PointLike): boolean {
    return this.#isClickable(point, this.states);
  }

  #isClickable(point: PointLike, states: readonly OverlayState[]): boolean {
    const layers = states
      .filter((state) => state.overlay.onClick)
      .flatMap((state) => state.overlay.layers.map((layer) => layer.id));
    if (!this.#map || layers.length === 0) return false;
    return this.#map.queryRenderedFeatures(point, { layers }).length > 0;
  }

  #overlaysAbove(id: string): readonly OverlayState[] {
    const { states } = this;
    return states.slice(states.findIndex((state) => state.overlay.id === id) + 1);
  }

  #addToMap(map: OverlayMap, state: OverlayState): void {
    addToMap(map, state);
    const { id, layers, onClick } = state.overlay;
    if (!onClick) return;
    const layerIds = layers.map((layer) => layer.id);
    map.on('click', layerIds, (event) => {
      if (this.areClicksPaused) return;
      if (!this.#isClickable(event.point, this.#overlaysAbove(id))) onClick(event);
    });
    // Overlays can overlap, so the pointer resets only after leaving them all.
    const setHovered = (hovered: boolean) => {
      if (hovered) this.#hovered.add(id);
      else this.#hovered.delete(id);
      map.getCanvas().style.cursor = this.#hovered.size > 0 ? 'pointer' : '';
    };
    map.on('mouseenter', layerIds, () => setHovered(true));
    map.on('mouseleave', layerIds, () => setHovered(false));
  }

  #update(id: string, change: Partial<Omit<OverlayState, 'overlay'>>): OverlayState {
    const current = this.#states.get(id);
    if (!current) throw new Error(`Unknown overlay "${id}"`);
    const next = { ...current, ...change };
    this.#states.set(id, next);
    for (const listener of this.#listeners) listener();
    return next;
  }
}

function addToMap(map: OverlayMap, { overlay, visible, opacity }: OverlayState): void {
  for (const [id, source] of Object.entries(overlay.sources)) {
    map.addSource(id, { ...source, attribution: overlay.attribution });
  }
  for (const layer of overlay.layers) {
    const own = overlay.layerBeforeIds?.[layer.id];
    const beforeId = own === undefined ? overlay.beforeId : (own ?? undefined);
    const below = beforeId !== undefined && map.getLayer(beforeId) ? beforeId : undefined;
    map.addLayer(
      {
        ...layer,
        layout: { ...layer.layout, visibility: visibility(visible) },
        paint: { ...layer.paint, ...Object.fromEntries(opacityPaint(layer, opacity)) },
      } as LayerSpecification,
      below,
    );
  }
}

function visibility(visible: boolean): 'visible' | 'none' {
  return visible ? 'visible' : 'none';
}

function checkOpacity(opacity: number): number {
  if (!(opacity >= 0 && opacity <= 1)) throw new RangeError(`Opacity out of range: ${opacity}`);
  return opacity;
}
