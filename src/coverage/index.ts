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
import { bandColor } from './bands';
import { lookUp, toGeoJson, type TravelTime, type TravelTimes } from './compute';
import { describe } from './describe';
import { CoverageLoader } from './loader';
import { renderCoveragePanel } from './panel';
import { initialSettings, type CoverageSettings } from './settings';

const COVERAGE = 'coverage';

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
  { panelContainer, origin, readout, provider, source, feed, initial, onSettings }: Options,
): Coverage {
  let times: TravelTimes = new Map();

  const loader = new CoverageLoader(provider, (state) => {
    // Shading for an earlier departure must not stay up while a new one loads.
    times = state.status === 'ready' ? state.times : new Map();
    map.getSource<GeoJSONSource>(COVERAGE)?.setData(toGeoJson(times));
    panel.update(state);
    readout.hide();
  });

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
    sources: { [COVERAGE]: { type: 'geojson', data: toGeoJson(times) } },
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

function fillColor({ bands }: CoverageSettings) {
  return bands ? bandColor() : coverage.color;
}
