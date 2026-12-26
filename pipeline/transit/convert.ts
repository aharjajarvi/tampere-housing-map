import type { Feature, LineString, Position } from 'geojson';
import type {
  LineCollection,
  LineProperties,
  StopCollection,
  TransitMeta,
  TransitMode,
} from '../../src/transit/types';
import { readColumns } from '../csv';

/** Returns the text of one file in the feed. */
export type ReadFeedFile = (name: string) => string;

const MODES: Readonly<Record<string, TransitMode>> = { '0': 'tram', '2': 'train', '3': 'bus' };

const WEEKDAYS = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
] as const;

export function buildLines(read: ReadFeedFile): LineCollection {
  const routes = readRoutes(read);
  const shapes = readShapes(read);
  const patterns = new Map<string, Feature<LineString, LineProperties>>();
  const trips = readColumns(read('trips.txt'), ['route_id', 'direction_id', 'shape_id']);
  for (const [routeId, direction, shapeId] of trips) {
    const key = JSON.stringify([routeId, direction, shapeId]);
    if (patterns.has(key)) continue;
    const coordinates = shapes.get(shapeId);
    if (!coordinates) throw new Error(`Route ${routeId}: shape "${shapeId}" is missing`);
    patterns.set(key, {
      type: 'Feature',
      properties: get(routes, routeId, 'route'),
      geometry: { type: 'LineString', coordinates },
    });
  }
  const features = [...patterns.values()].sort((a, b) =>
    compareNames(a.properties.shortName, b.properties.shortName),
  );
  return { type: 'FeatureCollection', features };
}

export function buildStops(read: ReadFeedFile): StopCollection {
  const routes = readRoutes(read);
  const routeOfTrip = new Map(readColumns(read('trips.txt'), ['trip_id', 'route_id']));
  const routesOfStop = new Map<string, Set<string>>();
  for (const [tripId, stopId] of readColumns(read('stop_times.txt'), ['trip_id', 'stop_id'])) {
    const routeId = get(routeOfTrip, tripId, 'trip');
    const known = routesOfStop.get(stopId);
    if (known) known.add(routeId);
    else routesOfStop.set(stopId, new Set([routeId]));
  }

  const columns = ['stop_id', 'stop_code', 'stop_name', 'zone_id', 'stop_lon', 'stop_lat'] as const;
  const features: StopCollection['features'] = [];
  for (const [stopId, code, name, zone, lon, lat] of readColumns(read('stops.txt'), columns)) {
    const lines = [...(routesOfStop.get(stopId) ?? [])]
      .map((routeId) => get(routes, routeId, 'route'))
      .sort((a, b) => compareNames(a.shortName, b.shortName));
    features.push({
      type: 'Feature',
      properties: {
        stopId,
        code,
        name,
        zone,
        modes: [...new Set(lines.map((line) => line.mode))].sort(),
        lines: lines.map((line) => line.routeId),
      },
      geometry: { type: 'Point', coordinates: toPosition(lon, lat) },
    });
  }
  return { type: 'FeatureCollection', features };
}

export function buildMeta(read: ReadFeedFile, feedTimestamp: string | null): TransitMeta {
  const services = new Set<string>();
  for (const [serviceId] of readColumns(read('trips.txt'), ['service_id'])) services.add(serviceId);
  const dates = new Set<string>();
  for (const [serviceId, runsOn] of datesByService(read)) {
    if (services.has(serviceId)) for (const date of runsOn) dates.add(date);
  }
  const sorted = [...dates].sort();
  const [validFrom, validTo] = [sorted[0], sorted.at(-1)];
  if (!validFrom || !validTo) throw new Error('The feed has no service on any date');
  return { validFrom, validTo, feedTimestamp };
}

/** The dates that each service of the feed runs on, as YYYY-MM-DD. */
export function datesByService(read: ReadFeedFile): Map<string, Set<string>> {
  const services = new Map<string, Set<string>>();
  const datesOf = (serviceId: string): Set<string> => {
    const dates = services.get(serviceId) ?? new Set<string>();
    services.set(serviceId, dates);
    return dates;
  };
  const calendar = readColumns(read('calendar.txt'), [
    'service_id',
    'start_date',
    'end_date',
    ...WEEKDAYS,
  ]);
  for (const [serviceId, start, end, ...runsOn] of calendar) {
    const dates = datesOf(serviceId);
    const last = parseDate(end);
    for (const day = parseDate(start); day <= last; day.setUTCDate(day.getUTCDate() + 1)) {
      if (runsOn[day.getUTCDay()] === '1') dates.add(day.toISOString().slice(0, 10));
    }
  }
  const exceptions = readColumns(read('calendar_dates.txt'), [
    'service_id',
    'date',
    'exception_type',
  ]);
  for (const [serviceId, date, type] of exceptions) {
    if (type === '2') datesOf(serviceId).delete(isoDate(date));
    else datesOf(serviceId).add(isoDate(date));
  }
  return services;
}

function readRoutes(read: ReadFeedFile): Map<string, LineProperties> {
  const routes = new Map<string, LineProperties>();
  const columns = [
    'route_id',
    'route_short_name',
    'route_long_name',
    'route_type',
    'route_color',
  ] as const;
  for (const [routeId, shortName, longName, type, color] of readColumns(
    read('routes.txt'),
    columns,
  )) {
    const mode = MODES[type];
    if (!mode) throw new Error(`Route ${routeId}: unknown route_type "${type}"`);
    routes.set(routeId, { routeId, shortName, longName, mode, color: color ? `#${color}` : null });
  }
  return routes;
}

export function readShapes(read: ReadFeedFile): Map<string, Position[]> {
  const points = new Map<string, { sequence: number; position: Position }[]>();
  const columns = ['shape_id', 'shape_pt_sequence', 'shape_pt_lon', 'shape_pt_lat'] as const;
  for (const [shapeId, sequence, lon, lat] of readColumns(read('shapes.txt'), columns)) {
    const point = { sequence: Number(sequence), position: toPosition(lon, lat) };
    const known = points.get(shapeId);
    if (known) known.push(point);
    else points.set(shapeId, [point]);
  }
  return new Map(
    [...points].map(([shapeId, list]) => [
      shapeId,
      list.sort((a, b) => a.sequence - b.sequence).map((point) => point.position),
    ]),
  );
}

/** Five decimals is about one metre. */
export function toPosition(lon: string, lat: string): Position {
  const position = [Number(lon), Number(lat)].map((value) => Math.round(value * 1e5) / 1e5);
  if (!lon || !lat || position.some(Number.isNaN)) {
    throw new Error(`Bad coordinates "${lon}", "${lat}"`);
  }
  return position;
}

function parseDate(date: string): Date {
  return new Date(`${isoDate(date)}T00:00:00Z`);
}

function isoDate(date: string): string {
  return `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`;
}

function compareNames(a: string, b: string): number {
  return a.localeCompare(b, 'fi', { numeric: true });
}

function get<T>(map: ReadonlyMap<string, T>, key: string, what: string): T {
  const value = map.get(key);
  if (value === undefined) throw new Error(`Unknown ${what} "${key}" in the feed`);
  return value;
}
