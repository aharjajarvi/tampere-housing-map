import type { FilterSpecification, Map as MapLibreMap } from 'maplibre-gl';
import { attributions } from '../attributions';
import { sportStyle as config } from '../config';
import type { LonLat } from '../geo';
import type { LayerRegistry } from '../layers/registry';
import { openPopup } from '../map/popup';
import { createSwitches, placePopup } from '../services';
import { drawIcon } from '../services/icons';
import { strings } from '../strings';
import {
  sportPlaceTypes,
  sportTypes,
  trackTypes,
  type SportCollection,
  type SportProperties,
  type SportType,
} from './types';

const SPORTS = 'sports';
const TRACKS_HIT = `${SPORTS}-tracks-hit`;
const IMAGE_PREFIX = 'sport-';
/** Many ski tracks run where the jogging tracks do, so the two are drawn side by side. */
const TRACK_OFFSET = { jogging: 1.5, skiing: -1.5 } as const;

/** Adds beaches, swimming halls, outdoor gyms and tracks. The map's style must have loaded. */
export function addSports(
  map: MapLibreMap,
  registry: LayerRegistry,
  data: SportCollection,
  onStartHere: (position: LonLat) => void,
): void {
  for (const type of sportPlaceTypes) {
    const icon = drawIcon(type);
    if (icon) map.addImage(`${IMAGE_PREFIX}${type}`, icon.image, { pixelRatio: icon.pixelRatio });
  }
  const places = new Map(data.features.map((place) => [place.properties.id, place]));
  const legend = createSwitches(sportTypes, strings.sportTypes, strings.sportsNote, (shown) => {
    map.setFilter(SPORTS, filterOf(sportPlaceTypes, shown));
    map.setFilter(TRACKS_HIT, filterOf(trackTypes, shown));
    for (const type of trackTypes) map.setFilter(`${SPORTS}-${type}`, filterOf([type], shown));
  });
  const all = new Set<SportType>(sportTypes);

  registry.register({
    id: SPORTS,
    label: strings.sports,
    attribution: attributions.lipas,
    initiallyVisible: false,
    sources: { [SPORTS]: { type: 'geojson', data } },
    layers: [
      ...trackTypes.map((type) => ({
        id: `${SPORTS}-${type}`,
        type: 'line' as const,
        source: SPORTS,
        minzoom: config.tracksMinZoom,
        filter: filterOf([type], all),
        layout: { 'line-join': 'round' as const },
        paint: {
          'line-color': config.colors[type],
          'line-width': 2.5,
          'line-offset': TRACK_OFFSET[type],
          ...(type === 'skiing' ? { 'line-dasharray': [3, 1.5] } : {}),
        },
      })),
      {
        // Wide enough to click.
        id: TRACKS_HIT,
        type: 'line',
        source: SPORTS,
        minzoom: config.tracksMinZoom,
        filter: filterOf(trackTypes, all),
        paint: { 'line-width': 12, 'line-opacity': 0 },
      },
      {
        id: SPORTS,
        type: 'symbol',
        source: SPORTS,
        minzoom: config.minZoom,
        filter: filterOf(sportPlaceTypes, all),
        layout: {
          'icon-image': ['concat', IMAGE_PREFIX, ['get', 'type']],
          'icon-size': ['interpolate', ['linear'], ['zoom'], config.minZoom, 0.55, 16, 1],
          // Leaving some out would look as if there were none.
          'icon-allow-overlap': true,
        },
      },
    ],
    legend: () => legend,
    onClick({ features = [], lngLat }) {
      const clicked = [...new Set(features.map(({ properties }) => Number(properties.id)))]
        .map((id) => places.get(id))
        .filter((place) => place !== undefined);
      // A place is a smaller target than the track it is by.
      const point = clicked.find(({ geometry }) => geometry.type === 'Point');
      const shown = point ? [point] : clicked;
      if (shown.length === 0) return;
      const [lon = 0, lat = 0] =
        point?.geometry.type === 'Point' ? point.geometry.coordinates : lngLat.toArray();
      const popup = openPopup(
        map,
        [lon, lat],
        sportPopup(
          shown.map(({ properties }) => properties),
          () => {
            onStartHere([lon, lat]);
            popup.remove();
          },
        ),
      );
    },
  });
}

/** How much of a track is lit. */
function lit(litKm: number, lengthKm: number | null): string {
  return lengthKm !== null && litKm >= lengthKm ? strings.allLit : strings.trackLit(litKm);
}

function filterOf(types: readonly SportType[], shown: ReadonlySet<SportType>): FilterSpecification {
  return ['in', ['get', 'type'], ['literal', types.filter((type) => shown.has(type))]];
}

/** Of one place, or of every track at the same spot, more briefly. */
export function sportPopup(
  sports: readonly SportProperties[],
  onStartHere: () => void,
): HTMLElement {
  return placePopup(
    sports.map(({ type, name, address, url, facilities, lengthKm, litKm }) => ({
      title: name ?? strings.sportType[type],
      facts: [
        ...(name === null ? [] : [strings.sportType[type]]),
        ...(lengthKm === null ? [] : [strings.trackLength(lengthKm)]),
        ...(litKm === null ? [] : [lit(litKm, lengthKm)]),
        ...facilities.map((facility) => strings.facilities[facility]),
      ],
      address: sports.length === 1 ? address : null,
      url: sports.length === 1 ? url : null,
    })),
    onStartHere,
  );
}
