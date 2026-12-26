import type {
  GeoJSONSourceSpecification,
  LayerSpecification,
  MapLayerMouseEvent,
  RasterSourceSpecification,
  VectorSourceSpecification,
} from 'maplibre-gl';

/** Source types that can carry an attribution, which every overlay must show. */
export type OverlaySource =
  GeoJSONSourceSpecification | RasterSourceSpecification | VectorSourceSpecification;

/** One entry in the layer panel, made of one or more MapLibre layers. */
export interface Overlay {
  readonly id: string;
  readonly label: string;
  /** HTML shown in the map's attribution control while the overlay is visible. */
  readonly attribution: string;
  /** Keys are source ids; they must be unique across all overlays. */
  readonly sources: Readonly<Record<string, OverlaySource>>;
  /** Drawn in order, the last one on top. */
  readonly layers: readonly LayerSpecification[];
  /**
   * Base map layer to draw this overlay below. Without it, or if the base map has
   * no such layer, the overlay goes on top.
   */
  readonly beforeId?: string;
  /** Other places for single layers, by layer id. Null puts one on top. */
  readonly layerBeforeIds?: Readonly<Record<string, string | null>>;
  /** Defaults to true. */
  readonly initiallyVisible?: boolean;
  /** Whether the layer panel offers it. Defaults to true. */
  readonly isListed?: boolean;
  /** From 0 to 1. Defaults to 1. */
  readonly initialOpacity?: number;
  /** Shown while the overlay is visible. May include controls, as for prices. */
  readonly legend?: () => HTMLElement;
  /** Called only for the topmost overlay with a handler at the clicked point. */
  readonly onClick?: (event: MapLayerMouseEvent) => void;
}

export interface OverlayState {
  readonly overlay: Overlay;
  readonly visible: boolean;
  readonly opacity: number;
}
