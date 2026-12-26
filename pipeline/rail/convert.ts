import type { Position } from 'geojson';
import type {
  LineCollection,
  LineProperties,
  StopCollection,
  StopTimetable,
} from '../../src/transit/types';
import { readColumns } from '../csv';
import { readShapes, toPosition, type ReadFeedFile } from '../transit/convert';
import { buildTimetables } from '../transit/timetables';

/** West, south, east, north. */
type Bounds = readonly [number, number, number, number];

/** GTFS extended route type for suburban trains, such as lines M and R. */
const LOCAL_TRAIN = '109';
/** `pickup_type` and `drop_off_type` where passengers may not board or leave. */
const NOT_AVAILABLE = '1';

/**
 * Local train lines and their stations inside `bounds`. The feed has a route for
 * every pair of end stations; those with the same letter become one line, named
 * after the pair with the most trips. Tracks are cut at the edge of the bounds.
 */
export function buildRail(
  read: ReadFeedFile,
  bounds: Bounds,
): { lines: LineCollection; stations: StopCollection } {
  const routes = new Map<string, { letter: string; name: string }>();
  const routeColumns = ['route_id', 'route_short_name', 'route_long_name', 'route_type'] as const;
  for (const [id, letter, name, type] of readColumns(read('routes.txt'), routeColumns)) {
    if (type === LOCAL_TRAIN) routes.set(id, { letter, name });
  }

  const stations = new Map<string, { code: string; name: string; position: Position }>();
  const stopColumns = [
    'stop_id',
    'parent_station',
    'stop_name',
    'stop_lon',
    'stop_lat',
    'location_type',
  ] as const;
  const stationOfStop = new Map<string, string>();
  for (const [id, parent, name, lon, lat, type] of readColumns(read('stops.txt'), stopColumns)) {
    if (type !== '1') {
      stationOfStop.set(id, parent);
      continue;
    }
    const position = toPosition(lon, lat);
    if (isInside(position, bounds)) stations.set(id, { code: id, name, position });
  }

  const trips = new Map<string, { letter: string; name: string; shapeId: string }>();
  const tripColumns = ['trip_id', 'route_id', 'shape_id'] as const;
  for (const [id, routeId, shapeId] of readColumns(read('trips.txt'), tripColumns)) {
    const route = routes.get(routeId);
    if (route) trips.set(id, { ...route, shapeId });
  }

  const lettersOfStation = new Map<string, Set<string>>();
  const localTrips = new Set<string>();
  const timeColumns = ['trip_id', 'stop_id', 'pickup_type', 'drop_off_type'] as const;
  for (const [tripId, stopId, pickup, dropOff] of readColumns(
    read('stop_times.txt'),
    timeColumns,
  )) {
    const trip = trips.get(tripId);
    // The feed also lists the stations that a train passes without stopping.
    if (!trip || (pickup === NOT_AVAILABLE && dropOff === NOT_AVAILABLE)) continue;
    const stationId = stationOfStop.get(stopId) ?? stopId;
    if (!stations.has(stationId)) continue;
    localTrips.add(tripId);
    lettersOfStation.set(
      stationId,
      (lettersOfStation.get(stationId) ?? new Set()).add(trip.letter),
    );
  }

  const tripsByName = new Map<string, Map<string, number>>();
  const shapesOfLetter = new Map<string, Set<string>>();
  for (const tripId of localTrips) {
    const trip = trips.get(tripId);
    if (!trip) continue;
    const { letter, name, shapeId } = trip;
    const names = tripsByName.get(letter) ?? new Map<string, number>();
    tripsByName.set(letter, names.set(name, (names.get(name) ?? 0) + 1));
    shapesOfLetter.set(letter, (shapesOfLetter.get(letter) ?? new Set()).add(shapeId));
  }
  if (tripsByName.size === 0) throw new Error('The feed has no local trains in the area');

  const shapes = readShapes(read);
  const features: LineCollection['features'] = [];
  for (const letter of [...shapesOfLetter.keys()].sort()) {
    const [mostUsed] = [...(tripsByName.get(letter) ?? [])].sort((a, b) => b[1] - a[1]);
    const properties: LineProperties = {
      routeId: lineId(letter),
      shortName: letter,
      longName: mostUsed?.[0] ?? '',
      mode: 'train',
      color: null,
    };
    // Routes in both directions often share the same track.
    const tracks = new Map<string, Position[]>();
    for (const shapeId of shapesOfLetter.get(letter) ?? []) {
      const shape = shapes.get(shapeId);
      if (!shape) throw new Error(`Line ${letter}: shape "${shapeId}" is missing`);
      for (const track of insideParts(shape, bounds)) tracks.set(JSON.stringify(track), track);
    }
    for (const coordinates of tracks.values()) {
      features.push({
        type: 'Feature',
        properties,
        geometry: { type: 'LineString', coordinates },
      });
    }
  }

  return {
    lines: { type: 'FeatureCollection', features },
    stations: {
      type: 'FeatureCollection',
      features: [...lettersOfStation].flatMap(([id, letters]) => {
        const station = stations.get(id);
        if (!station) return [];
        const { code, name, position } = station;
        return {
          type: 'Feature',
          properties: {
            stopId: stationId(id),
            code,
            name,
            zone: null,
            modes: ['train'],
            lines: [...letters].sort().map(lineId),
          },
          geometry: { type: 'Point', coordinates: position },
        };
      }),
    },
  };
}

/** Departures of the local trains from the given stations. All platforms count as one stop. */
export function buildRailTimetables(
  read: ReadFeedFile,
  stations: StopCollection,
): Map<string, StopTimetable> {
  const lines = new Map<string, string>();
  const routeColumns = ['route_id', 'route_short_name', 'route_type'] as const;
  for (const [id, letter, type] of readColumns(read('routes.txt'), routeColumns)) {
    if (type === LOCAL_TRAIN) lines.set(id, lineId(letter));
  }
  const wanted = new Set(stations.features.map(({ properties }) => properties.stopId));
  const stops = new Map<string, string>();
  for (const [id, parent] of readColumns(read('stops.txt'), ['stop_id', 'parent_station'])) {
    const station = stationId(parent || id);
    if (wanted.has(station)) stops.set(id, station);
  }
  return buildTimetables(read, {
    line: (id) => lines.get(id) ?? null,
    stop: (id) => stops.get(id) ?? null,
  });
}

/** Prefixed, so that it cannot equal a Nysse stop. */
function stationId(id: string): string {
  return `rail-${id}`;
}

/** Prefixed, so that it cannot equal a Nysse route. */
function lineId(letter: string): string {
  return `rail-${letter}`;
}

function isInside([lon = 0, lat = 0]: Position, [west, south, east, north]: Bounds): boolean {
  return lon >= west && lon <= east && lat >= south && lat <= north;
}

function insideParts(shape: readonly Position[], bounds: Bounds): Position[][] {
  const parts: Position[][] = [];
  let part: Position[] = [];
  for (const position of shape) {
    if (isInside(position, bounds)) {
      part.push(position);
    } else {
      parts.push(part);
      part = [];
    }
  }
  parts.push(part);
  return parts.filter(({ length }) => length > 1);
}
