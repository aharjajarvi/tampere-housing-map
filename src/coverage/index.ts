import type { FilterSpecification, GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { baseMap, coverage } from '../config';
import type { LonLat } from '../geo';
import type { LayerRegistry } from '../layers/registry';
import type { Origin } from '../origin';
import type { Readout } from '../readout';
import type { RoutingProvider } from '../routing/types';
import { strings } from '../strings';
import { finnishDate, selectableDates } from '../time';
import type { TransitMeta } from '../transit/types';
import { lookUp, toGeoJson, type TravelTime, type TravelTimes } from './compute';
import { describe } from './describe';
import { gradientColor } from './gradient';
import { CoverageLoader } from './loader';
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
   * says. Null beyond the maximum, or while there is no result.
   */
  travelTimeAt(position: LonLat): TravelTime | null;
}

interface Options {
  readonly panelContainer: HTMLElement;
  readonly origin: Origin;
  readonly readout: Readout;
  readonly provider: RoutingProvider;
  /** Null when walks have to be estimated. */
  readonly walks: StreetWalks | null;
  /** Where travel times come from, in words. */
  readonly source: string;
  readonly feed: TransitMeta;
  readonly initial: Partial<CoverageSettings>;
  readonly onSettings: () => void;
}

/** Shades the area reachable from the origin. The map's style must have loaded. */
export function addCoverage(
  map: MapLibreMap,
  registry: LayerRegistry,
  { panelContainer, origin, readout, provider, walks, source, feed, initial, onSettings }: Options,
): Coverage {
  let times: TravelTimes = new Map();

  const loader = new CoverageLoader(
    provider,
    (state) => {
      // Shading for an earlier departure must not stay up while a new one loads.
      times = state.status === 'ready' ? state.times : new Map();
      map.getSource<GeoJSONSource>(COVERAGE)?.setData(toGeoJson(times));
      showBoundaries();
      panel.update(state);
      readout.hide();
    },
    { walks },
  );

  function showBoundaries(): void {
    const { transfers, maxMinutes } = panel.settings;
    const { lines, labels } = transfers ? transferBoundaries(times, maxMinutes * 60) : noBoundaries;
    map.getSource<GeoJSONSource>(TRANSFER_LINES)?.setData(lines);
    map.getSource<GeoJSONSource>(TRANSFER_LABELS)?.setData(labels);
  }

  function reload(): void {
    const { position } = origin;
    const { instant } = panel;
    const { arriveBy } = panel.settings;
    loader.load(position && instant ? { origin: position, time: instant, arriveBy } : null);
  }

  const today = finnishDate();
  const dates = selectableDates(feed, today);
  const panel = renderCoveragePanel(
    panelContainer,
    dates,
    initialSettings(initial, dates, today),
    source,
    {
      onShading() {
        map.setFilter(COVERAGE, withinLimit(panel.settings));
        map.setPaintProperty(COVERAGE, 'fill-color', fillColor(panel.settings));
        showBoundaries();
        onSettings();
      },
      onDeparture() {
        reload();
        onSettings();
      },
      onRetry: () => loader.retry(),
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
    const time = registry.isVisible(COVERAGE) ? travelTimeAt(lngLat.wrap().toArray()) : null;
    return time && describe(time);
  });

  origin.onChange(reload);
  reload();
  return {
    get settings() {
      return panel.settings;
    },
    travelTimeAt,
  };
}

function withinLimit({ maxMinutes }: CoverageSettings): FilterSpecification {
  return ['<=', ['get', 'seconds'], maxMinutes * 60];
}

function fillColor({ bands, maxMinutes }: CoverageSettings) {
  return bands ? gradientColor(maxMinutes) : coverage.color;
}
