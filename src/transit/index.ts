import { Popup, type GeoJSONSource, type LngLat, type Map as MapLibreMap } from 'maplibre-gl';
import type { LonLat } from '../geo';
import type { LayerRegistry } from '../layers/registry';
import { finnishDate } from '../time';
import { lineIndex, type TransitData } from './data';
import { LINES, STOPS, linesOverlay, stopsOverlay } from './overlays';
import { renderTransitPanel } from './panel';
import { lineChoicePopup, stopPopup } from './popup';
import { createTimetableDialog } from './timetableDialog';
import type { LineProperties } from './types';
import { applyView, initialView, isLineShown, type TransitView } from './view';

/** Adds lines, stops and their controls. The map's style must have loaded. */
export function addTransit(
  map: MapLibreMap,
  registry: LayerRegistry,
  panelContainer: HTMLElement,
  data: TransitData,
  onStartHere: (position: LonLat) => void,
): void {
  const lines = lineIndex(data.lines);
  const stops = new Map(data.stops.features.map((stop) => [stop.properties.stopId, stop]));
  let view: TransitView = initialView;

  function change(update: Partial<TransitView>): void {
    view = { ...view, ...update };
    const selected = view.selectedLine === null ? undefined : lines.get(view.selectedLine);
    if (!selected || !isLineShown(selected, view)) view = { ...view, selectedLine: null };

    const shown = applyView(data, view);
    map.getSource<GeoJSONSource>(LINES)?.setData(shown.lines);
    map.getSource<GeoJSONSource>(STOPS)?.setData(shown.stops);
    panel.update(view);
  }

  function openPopup(at: LngLat | [number, number], content: HTMLElement): Popup {
    return new Popup({ maxWidth: '280px' }).setLngLat(at).setDOMContent(content).addTo(map);
  }

  const timetable = createTimetableDialog(lines, finnishDate());
  document.body.append(timetable.element);

  const panel = renderTransitPanel(panelContainer, lines, data.meta, finnishDate(), change);

  const shown = applyView(data, view);
  registry.register(
    linesOverlay(shown.lines, (event) => {
      const ids = new Set(event.features?.map((feature) => String(feature.properties.routeId)));
      const hit = [...lines.values()].filter((line) => ids.has(line.routeId));
      const [first] = hit;
      if (hit.length === 1 && first) {
        change({ selectedLine: first.routeId });
      } else if (hit.length > 1) {
        const popup = openPopup(
          event.lngLat,
          lineChoicePopup(hit, (selectedLine) => {
            change({ selectedLine });
            popup.remove();
          }),
        );
      }
    }),
  );
  registry.register(
    stopsOverlay(shown.stops, (event) => {
      const stop = stops.get(String(event.features?.[0]?.properties.stopId));
      if (!stop) return;
      const serving = stop.properties.lines
        .map((routeId) => lines.get(routeId))
        .filter((line): line is LineProperties => line !== undefined);
      const [lon = 0, lat = 0] = stop.geometry.coordinates;
      const popup = openPopup(
        [lon, lat],
        stopPopup(
          stop.properties,
          serving,
          (selectedLine) => {
            const line = lines.get(selectedLine);
            // A filtered-out line cannot be highlighted, so lift the filters.
            if (line && !isLineShown(line, view)) panel.clearFilters();
            change({ selectedLine });
          },
          () => {
            onStartHere([lon, lat]);
            popup.remove();
          },
          () => timetable.open(stop.properties),
        ),
      );
    }),
  );
}
