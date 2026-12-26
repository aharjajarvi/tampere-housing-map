import { Popup, type Map as MapLibreMap } from 'maplibre-gl';
import { attributions } from '../attributions';
import { baseMap, parks as style } from '../config';
import type { Overlay } from '../layers/types';
import { strings } from '../strings';
import type { ParkCollection, ParkProperties } from './types';

const PARKS = 'parks';

/** Zoned parks and green areas of the City of Tampere. */
export function parksOverlay(map: MapLibreMap, data: ParkCollection): Overlay {
  const parks = new Map(data.features.map(({ properties }) => [properties.parkId, properties]));
  return {
    id: PARKS,
    label: strings.parks,
    attribution: attributions.tampereParks,
    beforeId: baseMap.waterLayerId,
    initiallyVisible: false,
    sources: { [PARKS]: { type: 'geojson', data } },
    layers: [
      {
        id: PARKS,
        type: 'fill',
        source: PARKS,
        // Parks consist of parts, whose shared edges antialiasing would show.
        paint: { 'fill-color': style.color, 'fill-opacity': 0.45, 'fill-antialias': false },
      },
      // The source leaves out footpaths. This invisible edge closes those gaps for
      // clicks, which would otherwise move the chosen place.
      {
        id: `${PARKS}-hit`,
        type: 'line',
        source: PARKS,
        paint: { 'line-width': 12, 'line-opacity': 0 },
      },
    ],
    onClick({ features, lngLat }) {
      const park = parks.get(String(features?.[0]?.properties.parkId));
      if (!park) return;
      new Popup({ maxWidth: '280px' }).setLngLat(lngLat).setDOMContent(parkPopup(park)).addTo(map);
    },
  };
}

export function parkPopup({ name, useClass, areaM2 }: ParkProperties): HTMLElement {
  const root = document.createElement('div');
  root.className = 'map-popup';
  const heading = document.createElement('h3');
  heading.textContent = name ?? strings.unnamedPark;
  const details = document.createElement('p');
  details.textContent = `${strings.parkClasses[useClass] ?? useClass}, ${strings.area(areaM2)}`;
  root.append(heading, details);
  return root;
}
