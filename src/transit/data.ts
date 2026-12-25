import { loadProcessed } from '../data';
import type { LineCollection, LineProperties, StopCollection, TransitMeta } from './types';

export interface TransitData {
  readonly lines: LineCollection;
  readonly stops: StopCollection;
  /** Of the Nysse timetable. */
  readonly meta: TransitMeta;
}

/** Loads what `npm run data` built. Fails when it has not been run. */
export async function loadTransitData(): Promise<TransitData> {
  const [lines, stops, trainLines, stations, meta] = await Promise.all([
    loadProcessed<LineCollection>('transit/lines.geojson'),
    loadProcessed<StopCollection>('transit/stops.geojson'),
    loadProcessed<LineCollection>('transit/train-lines.geojson'),
    loadProcessed<StopCollection>('transit/stations.geojson'),
    loadProcessed<TransitMeta>('transit/meta.json'),
  ]);
  return {
    lines: { ...lines, features: [...lines.features, ...trainLines.features] },
    stops: { ...stops, features: [...stops.features, ...stations.features] },
    meta,
  };
}

/** One entry per line, in line-number order, trains last. */
export function lineIndex(lines: LineCollection): ReadonlyMap<string, LineProperties> {
  return new Map(lines.features.map(({ properties }) => [properties.routeId, properties]));
}
