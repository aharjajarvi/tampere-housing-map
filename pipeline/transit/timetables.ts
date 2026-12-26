import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { LineDepartures, StopTimetable } from '../../src/transit/types';
import { readColumns } from '../csv';
import { datesByService, type ReadFeedFile } from './convert';

const DAY_MIN = 24 * 60;
/** `pickup_type` where passengers may not board, such as the last stop of a trip. */
const NO_PICKUP = '1';
const DIRECTORY = 'data/processed/transit/timetables';

interface Names {
  /** The app's id for a line, or null to leave it out. */
  line(routeId: string): string | null;
  /** The app's id for a stop, or null to leave it out. */
  stop(stopId: string): string | null;
}

/** Minutes from the start of the service day, by line and destination, then by service. */
type Departures = Map<string, Map<string, number[]>>;

/** Every departure of every stop, by calendar day. */
export function buildTimetables(read: ReadFeedFile, names: Names): Map<string, StopTimetable> {
  const trips = new Map<string, { key: string; service: string }>();
  const tripColumns = ['trip_id', 'route_id', 'service_id', 'trip_headsign'] as const;
  for (const [id, routeId, service, headsign] of readColumns(read('trips.txt'), tripColumns)) {
    const line = names.line(routeId);
    if (line !== null) trips.set(id, { key: JSON.stringify([line, headsign]), service });
  }

  const byStop = new Map<string, Departures>();
  const used = new Set<string>();
  const timeColumns = ['trip_id', 'departure_time', 'stop_id', 'pickup_type'] as const;
  for (const [tripId, time, stopId, pickup] of readColumns(read('stop_times.txt'), timeColumns)) {
    const trip = trips.get(tripId);
    const stop = names.stop(stopId);
    if (!trip || stop === null) continue;
    // Stops where trips only end get an empty timetable, so that the app can say so.
    const lines = getOrAdd(byStop, stop, () => new Map<string, Map<string, number[]>>());
    if (pickup === NO_PICKUP) continue;
    const { key, service } = trip;
    const services = getOrAdd(lines, key, () => new Map<string, number[]>());
    getOrAdd(services, service, () => []).push(toMinutes(time));
    used.add(service);
  }

  const servicesOn = new Map<string, Set<string>>();
  for (const [service, dates] of datesByService(read)) {
    if (!used.has(service)) continue;
    for (const date of dates) getOrAdd(servicesOn, date, () => new Set<string>()).add(service);
  }
  const dates = [...servicesOn.keys()].sort();
  const [first, last] = [dates[0], dates.at(-1)];
  if (!first || !last) throw new Error('The feed has no departures');
  return new Map(
    [...byStop].map(([stop, lines]) => [stop, toTimetable(lines, servicesOn, first, last)]),
  );
}

/**
 * Days with the same departures share a pattern. A trip after midnight belongs to the
 * service of the day before (GTFS counts on past 24:00), and is moved to its own date here.
 */
function toTimetable(
  lines: Departures,
  servicesOn: ReadonlyMap<string, ReadonlySet<string>>,
  from: string,
  to: string,
): StopTimetable {
  let latest = 0;
  for (const services of lines.values()) {
    for (const times of services.values())
      for (const time of times) latest = Math.max(latest, time);
  }
  const daysBack = Math.floor(latest / DAY_MIN);
  const patterns = new Map<string, number>();
  const days: number[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) {
    const pattern: LineDepartures[] = [];
    for (const [key, services] of lines) {
      const minutes: number[] = [];
      for (let back = 0; back <= daysBack; back++) {
        const running = servicesOn.get(addDays(date, -back));
        if (!running) continue;
        for (const [service, times] of services) {
          if (!running.has(service)) continue;
          for (const time of times) {
            if (Math.floor(time / DAY_MIN) === back) minutes.push(time - back * DAY_MIN);
          }
        }
      }
      if (minutes.length === 0) continue;
      const [line, headsign] = JSON.parse(key) as [string, string];
      pattern.push({ line, headsign, minutes: minutes.sort((a, b) => a - b) });
    }
    days.push(getOrAdd(patterns, JSON.stringify(pattern), () => patterns.size));
  }
  return {
    from,
    days,
    patterns: [...patterns.keys()].map((text) => JSON.parse(text) as LineDepartures[]),
  };
}

/** Removes what an earlier run wrote, as stops can disappear from the feed. */
export async function clearTimetables(): Promise<void> {
  await rm(DIRECTORY, { recursive: true, force: true });
}

/** One file per stop, so that the app loads only the one asked for. */
export async function writeTimetables(
  timetables: ReadonlyMap<string, StopTimetable>,
): Promise<void> {
  await mkdir(DIRECTORY, { recursive: true });
  for (const [stopId, timetable] of timetables) {
    // The id comes from a downloaded file and must not lead to another directory.
    if (!/^[\p{L}\d_-]+$/u.test(stopId)) throw new Error(`Unusable stop id "${stopId}"`);
    await writeFile(join(DIRECTORY, `${stopId}.json`), `${JSON.stringify(timetable)}\n`);
  }
}

/** Seconds are dropped, so that a departure is never shown later than it is. */
function toMinutes(time: string): number {
  const match = /^\s*(\d{1,2}):(\d\d):(\d\d)$/.exec(time);
  if (!match) throw new Error(`Bad departure time "${time}"`);
  return Number(match[1]) * 60 + Number(match[2]);
}

function addDays(date: string, days: number): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
}

function getOrAdd<K, V>(map: Map<K, V>, key: K, create: () => V): V {
  let value = map.get(key);
  if (value === undefined) {
    value = create();
    map.set(key, value);
  }
  return value;
}
