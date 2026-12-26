import { attributions } from '../attributions';
import { baseMap, greenCover, services } from '../config';
import { colorLegend } from '../layers/legend';
import type { Overlay } from '../layers/types';
import { strings } from '../strings';

const COVER = 'green-cover';

/** Vegetation inside the City of Tampere, drawn by the city's map server. */
export function greenCoverOverlay(): Overlay {
  return {
    id: COVER,
    label: strings.greenCover,
    attribution: attributions.tampereLandCover,
    beforeId: baseMap.waterLayerId,
    initiallyVisible: false,
    sources: {
      [COVER]: {
        type: 'raster',
        tiles: [tileUrl()],
        tileSize: 256,
        bounds: [...greenCover.bounds],
        minzoom: greenCover.minTileZoom,
        maxzoom: greenCover.maxTileZoom,
      },
    },
    // With 256-pixel tiles, the map shows tiles one level above its own zoom.
    layers: [{ id: COVER, type: 'raster', source: COVER, minzoom: greenCover.minTileZoom - 1 }],
    legend: () =>
      colorLegend(
        greenCover.classes.map(({ color, label }) => ({
          color,
          label: strings.greenClasses[label],
        })),
      ),
  };
}

function tileUrl(): string {
  const query = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: greenCover.layer,
    styles: '',
    srs: 'EPSG:3857',
    width: '256',
    height: '256',
    format: 'image/png',
    transparent: 'true',
  });
  // MapLibre fills in this placeholder, so it must not be percent-encoded.
  return `${services.tampereGeoserverUrl}/maanpeite/wms?${query}&bbox={bbox-epsg-3857}`;
}
