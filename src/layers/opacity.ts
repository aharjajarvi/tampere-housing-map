import type { LayerSpecification } from 'maplibre-gl';

const OPACITY_PROPERTIES: Partial<Record<LayerSpecification['type'], readonly string[]>> = {
  background: ['background-opacity'],
  circle: ['circle-opacity', 'circle-stroke-opacity'],
  fill: ['fill-opacity'],
  'fill-extrusion': ['fill-extrusion-opacity'],
  heatmap: ['heatmap-opacity'],
  line: ['line-opacity'],
  raster: ['raster-opacity'],
  symbol: ['icon-opacity', 'text-opacity'],
};

/**
 * Paint properties that apply the panel's opacity to a layer, on top of the
 * opacity the layer defines itself.
 */
export function opacityPaint(layer: LayerSpecification, opacity: number): [string, unknown][] {
  const properties = OPACITY_PROPERTIES[layer.type];
  if (!properties) {
    throw new Error(`Layer "${layer.id}": opacity is not supported for type "${layer.type}"`);
  }
  const paint = (layer.paint ?? {}) as Record<string, unknown>;
  return properties.map((property) => {
    const own = paint[property] ?? 1;
    if (typeof own === 'number') return [property, own * opacity];
    // MapLibre only allows "zoom" in an outermost interpolate or step, so such
    // an expression cannot be multiplied.
    if (!Array.isArray(own) || JSON.stringify(own).includes('["zoom"]')) {
      throw new Error(`Layer "${layer.id}": ${property} must be a number or a zoomless expression`);
    }
    return [property, ['*', own, opacity]];
  });
}
