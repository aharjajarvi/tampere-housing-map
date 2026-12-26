import { addProtocol } from 'maplibre-gl';
import { attributions } from '../attributions';
import { baseMap, landCover, services } from '../config';
import type { Overlay } from '../layers/types';
import { colorLegend } from '../layers/legend';
import { strings } from '../strings';
import { recolor } from './recolor';

const LAND_COVER = 'land-cover';
/** Tiles under this scheme are fetched over HTTPS and then recoloured. */
const SCHEME = 'landcover';

/** Forest, parks, open nature and farmland across the region, from Corine. */
export function landCoverOverlay(): Overlay {
  addProtocol(SCHEME, async ({ url }, { signal }) => ({
    data: await loadTile(url.replace(`${SCHEME}://`, 'https://'), signal),
  }));
  return {
    id: LAND_COVER,
    label: strings.landCover,
    attribution: attributions.corine,
    beforeId: baseMap.waterLayerId,
    initiallyVisible: false,
    initialOpacity: 0.8,
    sources: {
      [LAND_COVER]: {
        type: 'raster',
        tiles: [tileUrl()],
        tileSize: 256,
        bounds: [...landCover.bounds],
        maxzoom: landCover.maxTileZoom,
      },
    },
    layers: [
      {
        id: LAND_COVER,
        type: 'raster',
        source: LAND_COVER,
        // The data is a grid of 20 m squares; smoothing would invent detail.
        paint: { 'raster-resampling': 'nearest' },
      },
    ],
    legend: () =>
      colorLegend(
        landCover.categories.map(({ color, label }) => ({
          color,
          label: strings.landCoverCategories[label],
        })),
      ),
  };
}

async function loadTile(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Land cover tile returned ${response.status}`);
  const image = await createImageBitmap(await response.blob());
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No 2D canvas');
  context.drawImage(image, 0, 0);
  const pixels = context.getImageData(0, 0, image.width, image.height);
  recolor(pixels.data, landCover.categories);
  context.putImageData(pixels, 0, 0);
  return (await canvas.convertToBlob()).arrayBuffer();
}

function tileUrl(): string {
  const query = new URLSearchParams({
    service: 'WMS',
    version: '1.1.1',
    request: 'GetMap',
    layers: landCover.layer,
    styles: '',
    srs: 'EPSG:3857',
    width: '256',
    height: '256',
    format: 'image/png',
    transparent: 'true',
  });
  const base = services.sykeLandCoverWmsUrl.replace('https://', `${SCHEME}://`);
  // MapLibre fills in this placeholder, so it must not be percent-encoded.
  return `${base}?${query}&bbox={bbox-epsg-3857}`;
}
