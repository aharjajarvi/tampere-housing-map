import { coverage } from './config';
import type { CoverageSettings } from './coverage/settings';
import type { LonLat } from './geo';

export interface MapView {
  readonly center: LonLat;
  readonly zoom: number;
}

/** What a bookmark restores (FR-1.4). */
export interface UrlState {
  readonly view: MapView;
  readonly origin: LonLat | null;
  /** The second place, if any. */
  readonly second: LonLat | null;
  readonly settings: CoverageSettings;
  /** Ids of the overlays that are switched on. */
  readonly visibleLayers: readonly string[];
}

export interface ParsedUrlState {
  readonly view?: MapView;
  readonly origin?: LonLat;
  readonly second?: LonLat;
  readonly settings: Partial<CoverageSettings>;
  readonly visibleLayers?: readonly string[];
}

/**
 * The state goes after `#`, which browsers never send to a server, so the chosen
 * place does not leak to the map or routing services through the page address.
 */
export function formatUrlState({
  view,
  origin,
  second,
  settings,
  visibleLayers,
}: UrlState): string {
  const parts = [
    ['map', [view.zoom.toFixed(2), ...latLon(view.center)].join('/')],
    ...(origin ? [['place', latLon(origin).join('/')]] : []),
    ...(second ? [['place2', latLon(second).join('/')]] : []),
    ['max', String(settings.maxMinutes)],
    [settings.arriveBy ? 'arrive' : 'depart', `${settings.date}T${settings.time}`],
    ...(settings.typical ? [['typical', '1']] : []),
    ['bands', settings.bands ? '1' : '0'],
    ['transfers', settings.transfers ? '1' : '0'],
    ['layers', visibleLayers.map(encodeURIComponent).join(',')],
  ];
  return `#${parts.map((part) => part.join('=')).join('&')}`;
}

/** Leaves out anything missing or malformed, as people edit addresses by hand. */
export function parseUrlState(hash: string): ParsedUrlState {
  const parameters = new URLSearchParams(hash.replace(/^#/, ''));
  const [zoom, ...center] = numbers(parameters.get('map'));
  const viewCenter = toLonLat(center);
  const origin = toLonLat(numbers(parameters.get('place')));
  const second = toLonLat(numbers(parameters.get('place2')));
  const layers = parameters.get('layers');
  return {
    ...(viewCenter && zoom !== undefined && zoom >= 0 && zoom <= 24
      ? { view: { center: viewCenter, zoom } }
      : {}),
    ...(origin ? { origin } : {}),
    // It has no meaning alone.
    ...(origin && second ? { second } : {}),
    settings: parseSettings(parameters),
    ...(layers === null ? {} : { visibleLayers: layers.split(',').filter(Boolean) }),
  };
}

function parseSettings(parameters: URLSearchParams): Partial<CoverageSettings> {
  const settings: { -readonly [K in keyof CoverageSettings]?: CoverageSettings[K] } = {};

  const maxSec = Number(parameters.get('max')) * 60;
  if (
    maxSec >= coverage.minTravelTimeSec &&
    maxSec <= coverage.maxTravelTimeSec &&
    maxSec % coverage.travelTimeStepSec === 0
  ) {
    settings.maxMinutes = maxSec / 60;
  }

  const arrive = parameters.get('arrive');
  const when = (arrive ?? parameters.get('depart') ?? '').split('T');
  const [date = '', time = ''] = when;
  if (arrive !== null) settings.arriveBy = true;
  if (/^\d{4}-\d\d-\d\d$/.test(date) && !Number.isNaN(Date.parse(date))) settings.date = date;
  if (/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) settings.time = time;

  if (parameters.get('typical') === '1') settings.typical = true;
  const bands = parameters.get('bands');
  if (bands === '0' || bands === '1') settings.bands = bands === '1';
  const transfers = parameters.get('transfers');
  if (transfers === '0' || transfers === '1') settings.transfers = transfers === '1';
  return settings;
}

function latLon([lon, lat]: LonLat): string[] {
  return [lat.toFixed(5), lon.toFixed(5)];
}

function numbers(text: string | null): number[] {
  return text ? text.split('/').map((part) => (part === '' ? NaN : Number(part))) : [];
}

function toLonLat([lat, lon, ...rest]: number[]): LonLat | null {
  if (lat === undefined || lon === undefined || rest.length > 0) return null;
  return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? [lon, lat] : null;
}
