import { loadProcessed } from '../data';
import type { LineCollection, LineProperties, StopCollection, TransitMeta } from './types';

export interface TransitData {
  readonly lines: LineCollection;
  readonly stops: StopCollection;
  readonly meta: TransitMeta;
}

/** Loads what `npm run data` built. Fails when it has not been run. */
export async function loadTransitData(): Promise<TransitData> {
  const [lines, stops, meta] = await Promise.all([
    loadProcessed<LineCollection>('transit/lines.geojson'),
    loadProcessed<StopCollection>('transit/stops.geojson'),
    loadProcessed<TransitMeta>('transit/meta.json'),
  ]);
  return { lines, stops, meta };
}

/** One entry per line, in line-number order. */
export function lineIndex(lines: LineCollection): ReadonlyMap<string, LineProperties> {
  return new Map(lines.features.map(({ properties }) => [properties.routeId, properties]));
}
