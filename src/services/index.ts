import { Popup, type FilterSpecification, type Map as MapLibreMap } from 'maplibre-gl';
import { attributions } from '../attributions';
import { serviceStyle as config } from '../config';
import type { LonLat } from '../geo';
import type { LayerRegistry } from '../layers/registry';
import { strings } from '../strings';
import { drawIcon, iconElement } from './icons';
import {
  serviceTypes,
  type ServiceCollection,
  type ServiceProperties,
  type ServiceType,
} from './types';

const SERVICES = 'services';
const IMAGE_PREFIX = 'service-';

/** Adds shops, daycares, schools and health services. The map's style must have loaded. */
export function addServices(
  map: MapLibreMap,
  registry: LayerRegistry,
  data: ServiceCollection,
  onStartHere: (position: LonLat) => void,
): void {
  for (const type of serviceTypes) {
    const icon = drawIcon(type);
    if (icon) map.addImage(`${IMAGE_PREFIX}${type}`, icon.image, { pixelRatio: icon.pixelRatio });
  }
  const places = new Map(data.features.map((place) => [place.properties.id, place]));
  const legend = createLegend((shown) => map.setFilter(SERVICES, filterOf(shown)));

  registry.register({
    id: SERVICES,
    label: strings.services,
    attribution: `${attributions.tampereServices} | ${attributions.openStreetMapServices}`,
    initiallyVisible: false,
    sources: { [SERVICES]: { type: 'geojson', data } },
    layers: [
      {
        id: SERVICES,
        type: 'symbol',
        source: SERVICES,
        minzoom: config.minZoom,
        layout: {
          'icon-image': ['concat', IMAGE_PREFIX, ['get', 'type']],
          'icon-size': ['interpolate', ['linear'], ['zoom'], config.minZoom, 0.55, 16, 1],
          // Leaving some out would look as if there were none.
          'icon-allow-overlap': true,
        },
      },
    ],
    legend: () => legend,
    onClick({ features }) {
      const place = places.get(Number(features?.[0]?.properties.id));
      if (!place) return;
      const [lon = 0, lat = 0] = place.geometry.coordinates;
      const popup = new Popup({ maxWidth: '280px' })
        .setLngLat([lon, lat])
        .setDOMContent(
          servicePopup(place.properties, () => {
            onStartHere([lon, lat]);
            popup.remove();
          }),
        )
        .addTo(map);
    },
  });
}

function filterOf(shown: ReadonlySet<ServiceType>): FilterSpecification {
  return ['in', ['get', 'type'], ['literal', [...shown]]];
}

/** A switch for each type, which also tells what its icon is. */
export function createLegend(onChange: (shown: ReadonlySet<ServiceType>) => void): HTMLElement {
  const shown = new Set<ServiceType>(serviceTypes);
  const element = document.createElement('div');
  element.className = 'services';
  for (const type of serviceTypes) {
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = true;
    toggle.addEventListener('change', () => {
      if (toggle.checked) shown.add(type);
      else shown.delete(type);
      onChange(shown);
    });
    const label = document.createElement('label');
    label.append(toggle, iconElement(type), strings.serviceTypes[type]);
    element.append(label);
  }
  element.append(paragraph(strings.servicesNote, 'note'));
  return element;
}

export function servicePopup(
  { type, name, address, url, grades, hasEveningCare }: ServiceProperties,
  onStartHere: () => void,
): HTMLElement {
  const root = document.createElement('div');
  root.className = 'map-popup';
  const heading = document.createElement('h3');
  heading.textContent = name ?? strings.serviceType[type];
  root.append(heading);
  const facts = [
    ...(name === null ? [] : [strings.serviceType[type]]),
    ...(grades === null ? [] : [strings.schoolGrades(grades.replace('-', '–'))]),
    ...(hasEveningCare ? [strings.eveningCare] : []),
  ];
  if (facts.length > 0) root.append(paragraph(facts.join(', ')));
  if (address !== null) root.append(paragraph(address));
  if (url !== null) {
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = strings.website;
    const line = paragraph('');
    line.append(link);
    root.append(line);
  }
  const start = document.createElement('button');
  start.type = 'button';
  start.textContent = strings.chooseService;
  start.addEventListener('click', onStartHere);
  root.append(start);
  return root;
}

function paragraph(text: string, className = ''): HTMLParagraphElement {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}
