import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { attributions, baseMap, prices } from '../config';
import { loadProcessed } from '../data';
import type { LonLat } from '../geo';
import type { LayerRegistry } from '../layers/registry';
import type { Origin } from '../origin';
import type { Readout } from '../readout';
import { strings } from '../strings';
import { areaAt, latestPrices, type LatestPrices } from './lookup';
import { rentMeasures, saleMeasure } from './measures';
import { createPricePanel } from './panel';
import type { PostalAreaCollection, PostalAreaProperties, PriceTable, RentTables } from './types';
import { describeArea, shadeAreas } from './view';

const PRICES = 'prices';
const NO_DATA = `${PRICES}-no-data`;

export interface PriceData {
  readonly areas: PostalAreaCollection;
  readonly sale: PriceTable;
  readonly rent: RentTables;
}

export async function loadPriceData(): Promise<PriceData> {
  const [areas, sale, rent] = await Promise.all([
    loadProcessed<PostalAreaCollection>('prices/postal-areas.geojson'),
    loadProcessed<PriceTable>('prices/sale.json'),
    loadProcessed<RentTables>('prices/rent.json'),
  ]);
  return { areas, sale, rent };
}

/** What is known about prices at a position, for annotating listings. */
export interface AreaPrices {
  readonly area: PostalAreaProperties;
  readonly sale: LatestPrices;
  /** Of the larger area around it, and only in Tampere. */
  readonly rent: LatestPrices;
  readonly archivedRent: LatestPrices;
}

export interface Prices {
  /** Newest prices of each kind, whatever the layer shows. Null outside the study area. */
  priceAt(position: LonLat): AreaPrices | null;
}

/** Colours postal areas by price. The map's style must have loaded. */
export function addPrices(
  map: MapLibreMap,
  registry: LayerRegistry,
  readout: Readout,
  origin: Origin,
  { areas, sale, rent }: PriceData,
): Prices {
  const panel = createPricePanel([saleMeasure(sale), ...rentMeasures(rent)], (view) => {
    map.getSource<GeoJSONSource>(PRICES)?.setData(shadeAreas(areas, view));
    readout.hide();
  });

  map.addImage(NO_DATA, hatching(prices.noDataColor));
  registry.register({
    id: PRICES,
    label: strings.prices,
    attribution: attributions.statFin,
    beforeId: baseMap.waterLayerId,
    initiallyVisible: false,
    sources: { [PRICES]: { type: 'geojson', data: shadeAreas(areas, panel.view) } },
    layers: [
      {
        id: PRICES,
        type: 'fill',
        source: PRICES,
        filter: ['has', 'color'],
        paint: { 'fill-color': ['get', 'color'], 'fill-opacity': prices.opacity },
      },
      {
        id: NO_DATA,
        type: 'fill',
        source: PRICES,
        filter: ['!', ['has', 'color']],
        paint: { 'fill-pattern': NO_DATA },
      },
      {
        id: `${PRICES}-border`,
        type: 'line',
        source: PRICES,
        paint: { 'line-color': prices.borderColor, 'line-width': 0.8 },
      },
    ],
    legend: () => panel.element,
  });

  // Not a click handler: areas cover the whole map, and clicks choose a place.
  const postalAreas = new Map(
    areas.features.map(({ properties }) => [properties.postalCode, properties]),
  );
  readout.add(({ point }) => {
    if (!registry.isVisible(PRICES)) return null;
    const [hit] = map.queryRenderedFeatures(point, { layers: [PRICES, NO_DATA] });
    const area = postalAreas.get(String(hit?.properties.postalCode));
    return area ? describeArea(area, panel.view) : null;
  });

  const showTrend = (position: LonLat | null) =>
    panel.showTrend(position && areaAt(areas, position));
  origin.onChange(showTrend);
  showTrend(origin.position);

  return {
    priceAt(position) {
      const area = areaAt(areas, position);
      return (
        area && {
          area,
          sale: latestPrices(sale, area.postalCode),
          rent: latestPrices(rent.current, area.postalCode),
          archivedRent: latestPrices(rent.archived, area.postalCode),
        }
      );
    },
  };
}

/** Diagonal lines on a transparent square that repeats without seams. */
function hatching(color: string): { width: number; height: number; data: Uint8ClampedArray } {
  const size = 8;
  const rgb = [1, 3, 5].map((start) => Number.parseInt(color.slice(start, start + 2), 16));
  const data = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if ((x + y) % size === 0) data.set([...rgb, 255], (y * size + x) * 4);
    }
  }
  return { width: size, height: size, data };
}
