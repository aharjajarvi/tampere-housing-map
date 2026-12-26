import { cellToBoundary } from 'h3-js';
import type { FeatureCollection, Polygon } from 'geojson';
import type { ExpressionSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { attributions } from '../attributions';
import { baseMap, greenShare } from '../config';
import { cellAt } from '../coverage/grid';
import { loadProcessed } from '../data';
import { colorLegend } from '../layers/legend';
import type { LayerRegistry } from '../layers/registry';
import type { Readout } from '../readout';
import { strings } from '../strings';
import type { GreenShares } from './types';

const SHARE = 'green-share';

/** How much of each hexagon is green, loaded when the layer is first switched on. */
export function addGreenShare(
  map: MapLibreMap,
  registry: LayerRegistry,
  readout: Readout,
  onFailed: () => void,
): void {
  let shares: GreenShares | null = null;
  let isRequested = false;

  registry.register({
    id: SHARE,
    label: strings.greenShare,
    attribution: attributions.corineShare,
    beforeId: baseMap.waterLayerId,
    initiallyVisible: false,
    initialOpacity: greenShare.opacity,
    sources: { [SHARE]: { type: 'geojson', data: shareShapes({}) } },
    layers: [
      {
        id: SHARE,
        type: 'fill',
        source: SHARE,
        // Antialiasing would draw the edges between hexagons.
        paint: { 'fill-color': shareColor(), 'fill-antialias': false },
      },
    ],
    legend: shareLegend,
  });

  async function loadOnce(): Promise<void> {
    if (isRequested || !registry.isVisible(SHARE)) return;
    isRequested = true;
    try {
      shares = await loadProcessed<GreenShares>('green/shares.json');
      map.getSource<GeoJSONSource>(SHARE)?.setData(shareShapes(shares));
    } catch (error) {
      console.error(error);
      onFailed();
    }
  }
  registry.onChange(() => void loadOnce());
  void loadOnce();

  readout.add(({ lngLat }) => {
    if (!shares || !registry.isVisible(SHARE)) return null;
    const share = shares[cellAt(lngLat.wrap().toArray())];
    return share === undefined ? null : strings.greenShareAt(share);
  });
}

export function shareShapes(shares: GreenShares): FeatureCollection<Polygon, { share: number }> {
  return {
    type: 'FeatureCollection',
    features: Object.entries(shares).map(([cell, share]) => ({
      type: 'Feature',
      properties: { share },
      geometry: { type: 'Polygon', coordinates: [cellToBoundary(cell, true)] },
    })),
  };
}

function shareColor(): ExpressionSpecification {
  const [first, ...rest] = greenShare.classes;
  const steps = rest.flatMap(({ from, color }) => [from, color]);
  return ['step', ['get', 'share'], first.color, ...steps] as ExpressionSpecification;
}

function shareLegend(): HTMLElement {
  const { classes } = greenShare;
  const legend = document.createElement('div');
  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = strings.greenShareNote;
  legend.append(
    colorLegend(
      classes.map(({ from, color }, index) => {
        const next = classes[index + 1];
        return { color, label: strings.greenShareClass(from, next ? next.from : 100) };
      }),
    ),
    note,
  );
  return legend;
}
