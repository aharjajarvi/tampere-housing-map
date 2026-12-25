import type { Map as MapLibreMap } from 'maplibre-gl';
import { baseMap } from '../config';
import type { LonLat } from '../geo';
import { strings } from '../strings';
import type { TravelTime } from './compute';

/**
 * Shows the travel time next to the pointer. `timeAt` returns null for no value.
 * Returns a function that hides it until the pointer moves again.
 */
export function addReadout(
  map: MapLibreMap,
  timeAt: (position: LonLat) => TravelTime | null,
): () => void {
  const box = document.createElement('div');
  box.className = 'readout';
  box.hidden = true;
  map.getContainer().append(box);

  map.on('mousemove', ({ point, lngLat }) => {
    const time = timeAt(lngLat.wrap().toArray());
    // Cells in lakes have times too, but nobody can stand there.
    box.hidden = time === null || isWater(map, point);
    if (time === null || box.hidden) return;
    box.textContent = describe(time);
    // Keep clear of the pointer, and inside the map near its edges.
    const { clientWidth, clientHeight } = map.getContainer();
    const x = point.x + 14 + box.offsetWidth > clientWidth ? -14 - box.offsetWidth : 14;
    const y = point.y + 14 + box.offsetHeight > clientHeight ? -14 - box.offsetHeight : 14;
    box.style.transform = `translate(${point.x + x}px, ${point.y + y}px)`;
  });
  const hide = () => {
    box.hidden = true;
  };
  map.on('mouseout', hide);
  map.on('movestart', hide);
  return hide;
}

export function describe({ seconds, transfers }: TravelTime): string {
  const minutes = strings.minutes(Math.ceil(seconds / 60));
  return transfers === null ? strings.onFoot(minutes) : strings.byTransit(minutes, transfers);
}

function isWater(map: MapLibreMap, point: { x: number; y: number }): boolean {
  const { waterLayerId } = baseMap;
  if (!map.getLayer(waterLayerId)) return false;
  return map.queryRenderedFeatures([point.x, point.y], { layers: [waterLayerId] }).length > 0;
}
