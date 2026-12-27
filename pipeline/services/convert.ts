import type { FeatureCollection, Point } from 'geojson';
import { distanceMetres, type LonLat } from '../../src/geo';
import type { ServiceCollection, ServiceProperties, ServiceType } from '../../src/services/types';
import type { OsmPlace } from '../osm';

/** What the city's layers of schools and daycares have in common, and what they do not. */
interface CityProperties {
  readonly NIMI: string | null;
  readonly OSOITE: string | null;
  readonly POSTITOIMIPAIKKA: string | null;
  /** A link as HTML. */
  readonly URL: string | null;
  readonly LUOKAT?: string | null;
  readonly ILTA_VUOROHOITO?: string | null;
}
/** Some have no position. */
export type CityLayer = FeatureCollection<Point | null, CityProperties>;

export interface ServiceSources {
  readonly groceries: readonly OsmPlace[];
  readonly amenities: readonly OsmPlace[];
  readonly citySchools: CityLayer;
  readonly cityDaycares: CityLayer;
}

export type Service = Omit<ServiceProperties, 'id'> & { readonly position: LonLat };

const CITY = 'Tampere';
/** The same place is at times mapped both as a point and as a building. */
const SAME_PLACE_METRES = 200;

/**
 * Daycares and comprehensive schools come from the City of Tampere inside it, as OpenStreetMap
 * lacks many there. The rest, and everything elsewhere, comes from OpenStreetMap.
 * `municipalityAt` gives null outside the study area; places there are kept, as they can be the
 * nearest ones for homes along its edge.
 */
export function collectServices(
  { groceries, amenities, citySchools, cityDaycares }: ServiceSources,
  municipalityAt: (position: LonLat) => string | null,
): Service[] {
  const fromOsm = [
    ...groceries.map((place) => toService(place, 'grocery')),
    ...amenities.flatMap((place) => {
      const type = typeOf(place.tags);
      return type === null ? [] : [toService(place, type)];
    }),
  ].filter(({ type, position }) => {
    const isFromCity = type === 'daycare' || type === 'school';
    return !(isFromCity && municipalityAt(position) === CITY);
  });
  const fromCity = [
    ...readCityLayer(citySchools, 'school'),
    ...readCityLayer(cityDaycares, 'daycare'),
  ].filter(({ position }) => municipalityAt(position) === CITY);

  const found: Service[] = [];
  for (const service of [...fromCity, ...fromOsm])
    if (!found.some((other) => isSame(other, service))) found.push(service);
  return found;
}

/** For the map: places in the study area. */
export function buildServices(
  sources: ServiceSources,
  municipalityAt: (position: LonLat) => string | null,
): ServiceCollection {
  const shown = collectServices(sources, municipalityAt).filter(
    ({ position }) => municipalityAt(position) !== null,
  );
  return {
    type: 'FeatureCollection',
    features: shown.map(({ position, ...properties }, id) => ({
      type: 'Feature',
      properties: { id, ...properties },
      geometry: { type: 'Point', coordinates: [...position] },
    })),
  };
}

/** Null for what is not shown: private clinics, dentists, and departments of hospitals. */
export function typeOf(tags: OsmPlace['tags']): ServiceType | null {
  const name = nameOf(tags) ?? '';
  switch (tags.amenity) {
    case 'pharmacy':
      return 'pharmacy';
    case 'kindergarten':
      return 'daycare';
    case 'school':
      return isComprehensive(name, tags.grades) ? 'school' : 'college';
    case 'hospital':
      return 'health';
    case 'clinic':
    case 'doctors':
      return /terveysasema|terveyskeskus|lähiasema|päivystys/i.test(name) ? 'health' : null;
    default:
      return null;
  }
}

/** Grades are seldom tagged, so the name has to tell. */
function isComprehensive(name: string, grades: string | undefined): boolean {
  if (/lukio|ammat|tredu|opisto|konservatorio/i.test(name)) return false;
  if (name !== '') return /koulu(?!tus)|school/i.test(name);
  return !(parseInt(grades ?? '', 10) > 9);
}

function nameOf({ name, alt_name, brand, operator, branch }: OsmPlace['tags']): string | null {
  const own = name ?? alt_name ?? brand ?? operator ?? null;
  // Many shops of a chain have only its name; the branch tells which one it is.
  return own !== null && branch && !own.includes(branch) ? `${own} ${branch}` : own;
}

function toService({ position, tags }: OsmPlace, type: ServiceType): Service {
  const street = [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ');
  return {
    type,
    name: nameOf(tags),
    address: tags['addr:street'] ? [street, tags['addr:city']].filter(Boolean).join(', ') : null,
    url: webAddress(tags.website ?? tags['contact:website']),
    grades: type === 'school' ? readGrades(tags.grades) : null,
    hasEveningCare: false,
    position,
  };
}

function readCityLayer({ features }: CityLayer, type: ServiceType): Service[] {
  if (features.length === 0) throw new Error(`The city's layer has no places of type ${type}`);
  return features.flatMap(({ geometry, properties }): Service[] => {
    if (!geometry) return [];
    const [lon = 0, lat = 0] = geometry.coordinates;
    const { NIMI, OSOITE, POSTITOIMIPAIKKA, URL, LUOKAT, ILTA_VUOROHOITO } = properties;
    const address = [OSOITE, POSTITOIMIPAIKKA].map(tidy).filter((part) => part !== null);
    return [
      {
        type,
        name: tidy(NIMI),
        address: tidy(OSOITE) === null ? null : address.join(', '),
        url: webAddress(/href="?([^\s">]+)/.exec(URL ?? '')?.[1]),
        grades: readGrades(LUOKAT),
        hasEveningCare: ILTA_VUOROHOITO === 'Kyllä',
        position: [lon, lat],
      },
    ];
  });
}

export const tidy = (text: string | null) => text?.replace(/\s+/g, ' ').trim() || null;

function readGrades(text: string | null | undefined): string | null {
  return text && /^\d-\d$/.test(text) ? text : null;
}

/** Links come from outside, and only these two kinds are safe to offer. */
export function webAddress(text: string | undefined): string | null {
  return text && /^https?:\/\/[^\s]+$/i.test(text) ? text : null;
}

function isSame(a: Service, b: Service): boolean {
  return (
    a.type === b.type &&
    a.name !== null &&
    a.name === b.name &&
    distanceMetres(a.position, b.position) < SAME_PLACE_METRES
  );
}
