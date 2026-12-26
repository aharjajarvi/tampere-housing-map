import type { FilterSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { baseMap, coverage } from '../config';
import type { LonLat } from '../geo';
import type { LayerRegistry } from '../layers/registry';
import type { Origins } from '../origin';
import type { Readout } from '../readout';
import type { RoutingProvider } from '../routing/types';
import { strings } from '../strings';
import { finnishDate, selectableDates } from '../time';
import type { TransitMeta } from '../transit/types';
import { combineStates } from './both';
import { lookUp, toGeoJson, type TravelTime, type TravelTimes } from './compute';
import { describe } from './describe';
import { gradientColor } from './gradient';
import { CoverageLoader, type CoverageState } from './loader';
import { renderCoveragePanel } from './panel';
import { initialSettings, type CoverageSettings } from './settings';
import { noBoundaries, transferBoundaries } from './transfers';
import type { StreetWalks } from './walks';

const COVERAGE = 'coverage';
const TRANSFER_LINES = 'coverage-transfer-lines';
const TRANSFER_LABELS = 'coverage-transfer-labels';

export interface Coverage {
  readonly settings: CoverageSettings;
  /**
   * Travel time between the chosen place and a position, whatever the slider
   * says; with two places, the longer one. Null beyond the maximum, or while there is no result.
   */
  travelTimeAt(position: LonLat): TravelTime | null;
  /** Without "ready", a missing travel time says nothing. */
  readonly status: CoverageState['status'];
  /** How many places are chosen, from 0 to 2. */
  readonly placeCount: number;
  /** Calls back when the travel times, their state or the settings have changed. */
  onChange(listener: () => void): void;
}

interface Options {
  readonly panelContainer: HTMLElement;
  readonly origins: Origins;
  readonly readout: Readout;
  readonly provider: RoutingProvider;
  /** Null when walks have to be estimated. */
  readonly walks: StreetWalks | null;
  /** Whether the provider may be asked for many departures at once. */
  readonly canSample: boolean;
  /** Where travel times come from, in words. */
  readonly source: string;
  readonly feed: TransitMeta;
  readonly initial: Partial<CoverageSettings>;
  readonly onSettings: () => void;
}

/** Shades the area reachable from the origin. The map's style must have loaded. */
export function addCoverage(map: MapLibreMap, registry: LayerRegistry, options: Options): Coverage {
  const { panelContainer, origins, readout, provider, walks, feed, initial, onSettings } = options;
  const places = [origins.first, origins.second];
  let times: TravelTimes = new Map();
  let status: CoverageState['status'] = 'idle';
  const listeners: (() => void)[] = [];
  const notify = () => {
    for (const listener of listeners) listener();
  };

  const states: CoverageState[] = places.map(() => ({ status: 'idle' }));
  const loaders = places.map(
    (_, index) =>
      new CoverageLoader(
        provider,
        (state) => {
          states[index] = state;
          if (!isReloading) show();
        },
        { walks },
      ),
  );
  /** While true, the results of the two places can be for different departures. */
  let isReloading = false;

  /** The second place counts only while there is one. */
  const inUse = () => states.filter((_, index) => index === 0 || places[index]?.position);

  function show(): void {
    const state = combineStates(inUse());
    status = state.status;
    // Shading for an earlier departure must not stay up while a new one loads.
    times = state.status === 'ready' ? state.times : new Map();
    map.getSource<GeoJSONSource>(COVERAGE)?.setData(toGeoJson(times));
    showBoundaries();
    panel.update(state);
    readout.hide();
    notify();
  }

  function showBoundaries(): void {
    const { transfers, maxMinutes } = panel.settings;
    const { lines, labels } = transfers ? transferBoundaries(times, maxMinutes * 60) : noBoundaries;
    map.getSource<GeoJSONSource>(TRANSFER_LINES)?.setData(lines);
    map.getSource<GeoJSONSource>(TRANSFER_LABELS)?.setData(labels);
  }

  function reload(): void {
    const { instant } = panel;
    const { arriveBy, typical: isTypical } = panel.settings;
    isReloading = true;
    for (const [index, { position }] of places.entries()) {
      const departure =
        position && instant ? { origin: position, time: instant, arriveBy, isTypical } : null;
      loaders[index]?.load(departure);
    }
    isReloading = false;
    show();
  }

  const today = finnishDate();
  const dates = selectableDates(feed, today);
  const panel = renderCoveragePanel(
    panelContainer,
    dates,
    initialSettings(initial, dates, today),
    options.source,
    options.canSample,
    {
      onShading() {
        map.setFilter(COVERAGE, withinLimit(panel.settings));
        map.setPaintProperty(COVERAGE, 'fill-color', fillColor(panel.settings));
        showBoundaries();
        onSettings();
        notify();
      },
      onDeparture() {
        reload();
        onSettings();
      },
      onRetry() {
        for (const [index, loader] of loaders.entries())
          if (states[index]?.status === 'failed') loader.retry();
      },
    },
  );

  registry.register({
    id: COVERAGE,
    label: strings.coverageLayer,
    attribution: provider.attribution,
    // Water is drawn over the shading, so that lakes are never shaded.
    beforeId: baseMap.waterLayerId,
    // Roads would cut the transfer lines into pieces.
    layerBeforeIds: {
      [`${TRANSFER_LINES}-casing`]: baseMap.firstLabelLayerId,
      [TRANSFER_LINES]: baseMap.firstLabelLayerId,
      [TRANSFER_LABELS]: null,
    },
    sources: {
      [COVERAGE]: { type: 'geojson', data: toGeoJson(times) },
      [TRANSFER_LINES]: { type: 'geojson', data: noBoundaries.lines },
      [TRANSFER_LABELS]: { type: 'geojson', data: noBoundaries.labels },
    },
    layers: [
      {
        id: COVERAGE,
        type: 'fill',
        source: COVERAGE,
        filter: withinLimit(panel.settings),
        paint: {
          'fill-color': fillColor(panel.settings),
          'fill-opacity': coverage.opacity,
          // Antialiasing would draw the edges between cells.
          'fill-antialias': false,
        },
      },
      // A white edge keeps the line apart from the darkest shading.
      {
        id: `${TRANSFER_LINES}-casing`,
        type: 'line',
        source: TRANSFER_LINES,
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': '#fff', 'line-width': 5 },
      },
      {
        id: TRANSFER_LINES,
        type: 'line',
        source: TRANSFER_LINES,
        layout: { 'line-cap': 'round' },
        paint: { 'line-color': coverage.transferLineColor, 'line-width': 2.2 },
      },
      {
        id: TRANSFER_LABELS,
        type: 'symbol',
        source: TRANSFER_LABELS,
        layout: {
          'text-field': [
            'match',
            ['get', 'transfers'],
            0,
            strings.transfers(0),
            1,
            strings.transfers(1),
            2,
            strings.transfers(2),
            ['concat', ['get', 'transfers'], '+'],
          ],
          'text-font': ['Noto Sans Bold'],
          'text-size': 13,
          // Below the marker of the chosen place.
          'text-offset': [0, 0.9],
          // Where labels would overlap, that of the larger area stays.
          'symbol-sort-key': ['-', ['get', 'cells']],
        },
        paint: {
          'text-color': coverage.transferLineColor,
          'text-halo-color': '#fff',
          'text-halo-width': 2,
        },
      },
    ],
  });

  const travelTimeAt = (position: LonLat) => lookUp(times, position);
  readout.add(({ lngLat }) => {
    if (!registry.isVisible(COVERAGE)) return null;
    const position = lngLat.wrap().toArray();
    const each = inUse().map((state) =>
      state.status === 'ready' ? lookUp(state.times, position) : null,
    );
    if (each.every((time) => time === null)) return null;
    if (each.length === 1) return each[0] ? describe(each[0]) : null;
    const lines = document.createElement('div');
    for (const [index, time] of each.entries()) {
      const line = document.createElement('div');
      line.textContent = strings.timeFrom(
        index + 1,
        time ? describe(time) : strings.beyondMaximum(coverage.maxTravelTimeSec / 60),
      );
      lines.append(line);
    }
    return lines;
  });

  for (const place of places) place.onChange(reload);
  reload();
  return {
    get settings() {
      return panel.settings;
    },
    get status() {
      return status;
    },
    get placeCount() {
      return places.filter(({ position }) => position).length;
    },
    travelTimeAt,
    onChange(listener) {
      listeners.push(listener);
    },
  };
}

function withinLimit({ maxMinutes }: CoverageSettings): FilterSpecification {
  return ['<=', ['get', 'seconds'], maxMinutes * 60];
}

function fillColor({ bands, maxMinutes }: CoverageSettings) {
  return bands ? gradientColor(maxMinutes) : coverage.color;
}
