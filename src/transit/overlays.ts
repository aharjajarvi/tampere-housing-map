import type { ExpressionSpecification, MapLayerMouseEvent } from 'maplibre-gl';
import { attributions } from '../attributions';
import { transitStyle } from '../config';
import type { Overlay } from '../layers/types';
import { strings } from '../strings';
import type { TransitMode } from './types';
import type { applyView } from './view';

export const LINES = 'transit-lines';
export const STOPS = 'transit-stops';
const STATIONS = 'transit-stations';
const SELECTED_STOPS = 'transit-stops-selected';

type ModeColors = Readonly<Record<TransitMode, string>>;

function colorByMode(colors: ModeColors): ExpressionSpecification {
  return ['match', ['get', 'mode'], 'tram', colors.tram, 'train', colors.train, colors.bus];
}

// Dimmed lines are pale rather than translucent: many lines share a street, and
// translucent ones would add up to full strength there.
const lineColor: ExpressionSpecification = [
  'case',
  ['==', ['get', 'emphasis'], 'dimmed'],
  colorByMode(transitStyle.dimmedModeColors),
  colorByMode(transitStyle.modeColors),
];

/** Trams above buses, and the selected line above everything. */
const lineOrder: ExpressionSpecification = [
  '+',
  ['match', ['get', 'mode'], 'bus', 0, 1],
  ['match', ['get', 'emphasis'], 'selected', 2, 0],
];

const lineWeight: ExpressionSpecification = [
  '*',
  ['match', ['get', 'mode'], 'bus', 1, 1.8],
  ['match', ['get', 'emphasis'], 'selected', 2, 1],
];

/** Grows with zoom; `extra` pixels are added at every zoom. */
function lineWidth(extra: number): ExpressionSpecification {
  const at = (scale: number): ExpressionSpecification => ['+', extra, ['*', scale, lineWeight]];
  return ['interpolate', ['linear'], ['zoom'], 9, at(0.7), 15, at(3)];
}

const stopOpacity: ExpressionSpecification = ['match', ['get', 'emphasis'], 'dimmed', 0.15, 1];

const isSelected: ExpressionSpecification = ['==', ['get', 'emphasis'], 'selected'];
const isStation: ExpressionSpecification = ['in', 'train', ['get', 'modes']];

const stopPaint = {
  'circle-color': '#fff',
  'circle-stroke-color': '#333',
  'circle-stroke-width': 1.5,
};

type Shown = ReturnType<typeof applyView>;
type ClickHandler = (event: MapLayerMouseEvent) => void;

export function linesOverlay(lines: Shown['lines'], onClick: ClickHandler): Overlay {
  return {
    id: LINES,
    label: strings.transitLines,
    attribution: `${attributions.nysse} | ${attributions.rail}`,
    sources: { [LINES]: { type: 'geojson', data: lines } },
    layers: [
      // A white edge keeps lines readable on top of coloured areas.
      {
        id: `${LINES}-casing`,
        type: 'line',
        source: LINES,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#fff', 'line-width': lineWidth(1.5) },
      },
      {
        id: LINES,
        type: 'line',
        source: LINES,
        layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': lineOrder },
        paint: {
          'line-color': lineColor,
          'line-width': lineWidth(0),
        },
      },
      // Invisible and wide, so that thin lines are easy to click.
      {
        id: `${LINES}-hit`,
        type: 'line',
        source: LINES,
        paint: { 'line-width': 12, 'line-opacity': 0 },
      },
    ],
    onClick,
  };
}

export function stopsOverlay(stops: Shown['stops'], onClick: ClickHandler): Overlay {
  return {
    id: STOPS,
    label: strings.transitStops,
    attribution: `${attributions.nysse} | ${attributions.rail}`,
    sources: { [STOPS]: { type: 'geojson', data: stops } },
    layers: [
      {
        id: STOPS,
        type: 'circle',
        source: STOPS,
        minzoom: transitStyle.stopMinZoom,
        filter: ['!', ['any', isSelected, isStation]],
        paint: {
          ...stopPaint,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 13, 2.5, 16, 6],
          'circle-opacity': stopOpacity,
          'circle-stroke-opacity': stopOpacity,
        },
      },
      // The few train stations show at every zoom level.
      {
        id: STATIONS,
        type: 'circle',
        source: STOPS,
        filter: ['all', isStation, ['!', isSelected]],
        paint: {
          ...stopPaint,
          'circle-stroke-color': transitStyle.modeColors.train,
          'circle-stroke-width': 2.5,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 3, 13, 5, 16, 8],
          'circle-opacity': stopOpacity,
          'circle-stroke-opacity': stopOpacity,
        },
      },
      // Stops of the selected line show at every zoom level.
      {
        id: SELECTED_STOPS,
        type: 'circle',
        source: STOPS,
        filter: isSelected,
        paint: {
          ...stopPaint,
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 10, 2, 13, 4, 16, 7],
        },
      },
    ],
    onClick,
  };
}
