import { defaultView, studyArea } from '../config';
import type { LonLat } from '../geo';
import { strings } from '../strings';

/** A place to choose from what was typed. */
export interface FoundPlace {
  readonly name: string;
  /** Tells places of the same name apart. */
  readonly detail: string;
  readonly position: LonLat;
}

/** Offers addresses, stops and other places by the start of their name. */
export interface PlaceSearch {
  /** The likeliest first. Rejects when the service does not answer. */
  suggest(text: string, signal: AbortSignal): Promise<FoundPlace[]>;
}

const MAX_FOUND = 5;
/** Municipalities and districts, among the areas a place lies in. */
const MUNICIPALITY_LEVEL = 8;
const DISTRICT_LEVEL = 10;
/** How much places nearby are preferred: without it, half of those found are elsewhere in Finland. */
const PLACE_BIAS = '5';

/** Asks one's own MOTIS server, so that destinations stay on this computer. */
export class MotisPlaceSearch implements PlaceSearch {
  readonly #endpoint: string;

  constructor(baseUrl: string) {
    this.#endpoint = `${baseUrl.replace(/\/+$/, '')}/api/v1/geocode`;
  }

  async suggest(text: string, signal: AbortSignal): Promise<FoundPlace[]> {
    const [lon, lat] = defaultView.center;
    const parameters = new URLSearchParams({
      text,
      place: `${lat},${lon}`,
      placeBias: PLACE_BIAS,
    });
    const response = await fetch(`${this.#endpoint}?${parameters}`, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    });
    if (!response.ok) throw new Error(`The address search returned ${response.status}`);
    return readPlaces(await response.json(), text);
  }
}

/** Places in the study area, each once. Those that begin as typed come first. */
export function readPlaces(results: unknown, text: string): FoundPlace[] {
  if (!Array.isArray(results)) throw new Error('The address search gave no list');
  const wanted = text.trim().toLowerCase();
  const found = new Map<string, FoundPlace>();
  for (const result of results as readonly Partial<Record<string, unknown>>[]) {
    const { name, type, lat, lon, areas } = result;
    if (typeof name !== 'string' || typeof lat !== 'number' || typeof lon !== 'number') continue;
    const areaAt = (level: number) =>
      (Array.isArray(areas) ? (areas as { name?: unknown; adminLevel?: unknown }[]) : [])
        .filter(({ adminLevel }) => adminLevel === level)
        .map((area) => area.name)
        .find((each) => typeof each === 'string');
    const municipality = areaAt(MUNICIPALITY_LEVEL);
    if (!studyArea.municipalities.some((known) => known.name === municipality)) continue;
    const district = areaAt(DISTRICT_LEVEL);
    const detail = [
      ...(type === 'STOP' ? [strings.stopKind] : []),
      ...(district === undefined || district === name ? [] : [district]),
      municipality,
    ].join(', ');
    const key = `${name} ${detail}`;
    if (!found.has(key)) found.set(key, { name, detail, position: [lon, lat] });
  }
  const isStart = ({ name }: FoundPlace) => name.toLowerCase().startsWith(wanted);
  const all = [...found.values()];
  return [...all.filter(isStart), ...all.filter((place) => !isStart(place))].slice(0, MAX_FOUND);
}
