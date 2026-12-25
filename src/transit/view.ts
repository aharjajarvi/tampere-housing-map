import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import type { TransitData } from './data';
import type { LineProperties, StopProperties, TransitMode } from './types';

/** What the user has chosen to see. */
export interface TransitView {
  readonly hiddenModes: ReadonlySet<TransitMode>;
  /** Lower-case line numbers to show. Empty shows all of them. */
  readonly lineNumbers: ReadonlySet<string>;
  /** `routeId` of the highlighted line. */
  readonly selectedLine: string | null;
}

export type Emphasis = 'normal' | 'dimmed' | 'selected';

export type ShownLine = LineProperties & { readonly emphasis: Emphasis };
export type ShownStop = StopProperties & { readonly emphasis: Emphasis };

export const initialView: TransitView = {
  hiddenModes: new Set(),
  lineNumbers: new Set(),
  selectedLine: null,
};

/** Splits text such as "1, 3 8a" into line numbers. */
export function parseLineNumbers(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .split(/[\s,;]+/)
      .filter(Boolean),
  );
}

export function isLineShown(line: LineProperties, view: TransitView): boolean {
  return (
    !view.hiddenModes.has(line.mode) &&
    (view.lineNumbers.size === 0 || view.lineNumbers.has(line.shortName.toLowerCase()))
  );
}

/** The features to draw: filtered, and marked with how to draw them. */
export function applyView(
  data: Pick<TransitData, 'lines' | 'stops'>,
  view: TransitView,
): {
  lines: FeatureCollection<LineString, ShownLine>;
  stops: FeatureCollection<Point, ShownStop>;
} {
  const { selectedLine } = view;
  const emphasis = (isSelected: boolean): Emphasis =>
    selectedLine === null ? 'normal' : isSelected ? 'selected' : 'dimmed';

  const shownLines = data.lines.features.filter((line) => isLineShown(line.properties, view));
  const shownIds = new Set(shownLines.map((line) => line.properties.routeId));
  const isFiltered = view.hiddenModes.size > 0 || view.lineNumbers.size > 0;
  const shownStops = data.stops.features.filter(
    // A stop without lines matches no filter, but belongs to the full picture.
    ({ properties }) => !isFiltered || properties.lines.some((line) => shownIds.has(line)),
  );
  return {
    lines: collection(shownLines, (line) => emphasis(line.routeId === selectedLine)),
    stops: collection(shownStops, (stop) =>
      emphasis(selectedLine !== null && stop.lines.includes(selectedLine)),
    ),
  };
}

function collection<G extends LineString | Point, P>(
  features: readonly Feature<G, P>[],
  emphasis: (properties: P) => Emphasis,
): FeatureCollection<G, P & { emphasis: Emphasis }> {
  return {
    type: 'FeatureCollection',
    features: features.map((feature) => ({
      ...feature,
      properties: { ...feature.properties, emphasis: emphasis(feature.properties) },
    })),
  };
}
