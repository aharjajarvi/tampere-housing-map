import { studyArea } from '../src/config';
import type { LonLat } from '../src/geo';

const [west, south, east, north] = studyArea.bounds;

/** A query of Overpass for everything whose tag `key` matches one of `values`, in the study area. */
export function overpassQuery(key: string, values: readonly string[]): string {
  return `[out:json][timeout:60];nwr["${key}"~"^(${values.join('|')})$"](${south},${west},${north},${east});out center tags;`;
}

export interface OsmPlace {
  readonly position: LonLat;
  readonly tags: Readonly<Record<string, string | undefined>>;
}

/** Reads an Overpass answer. A cut-off one is an error, not a region with fewer places. */
export function parseOverpass(body: unknown): OsmPlace[] {
  const { elements, remark } = body as { elements?: unknown; remark?: unknown };
  if (remark !== undefined) throw new Error(`Overpass: ${String(remark)}`);
  if (!Array.isArray(elements)) throw new Error('Unexpected answer from Overpass');
  return elements.flatMap((element: OverpassElement): OsmPlace[] => {
    const { lon, lat } = element.center ?? element;
    if (typeof lon !== 'number' || typeof lat !== 'number') return [];
    return [{ position: [lon, lat], tags: element.tags ?? {} }];
  });
}

interface OverpassElement {
  readonly lon?: number;
  readonly lat?: number;
  /** Instead of the above, for buildings. */
  readonly center?: { readonly lon: number; readonly lat: number };
  readonly tags?: OsmPlace['tags'];
}
