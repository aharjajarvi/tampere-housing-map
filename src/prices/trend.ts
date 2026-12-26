import { prices } from '../config';
import { locale } from '../language';
import { strings } from '../strings';
import type { PostalAreaProperties } from './types';
import { describePrice, describeTotal, priceIn, type PriceView } from './view';

export interface Trend {
  readonly element: HTMLElement;
  update(area: PostalAreaProperties | null, view: PriceView): void;
}

const WIDTH = 200;
const HEIGHT = 96;
const PLOT = { left: 34, right: WIDTH - 8, top: 8, bottom: HEIGHT - 18 };

interface Point {
  readonly x: number;
  readonly y: number;
}

/** Price history of one area, for the measure and dwelling type in view. */
export function createTrend(): Trend {
  const element = document.createElement('div');
  element.className = 'price-trend';
  return {
    element,
    update(area, view) {
      element.replaceChildren(...(area ? renderArea(area, view) : [note(strings.trendNoPlace)]));
    },
  };
}

function renderArea(area: PostalAreaProperties, view: PriceView): Node[] {
  const { measure, type } = view;
  const { periods } = measure.table;
  const heading = document.createElement('h3');
  heading.textContent = strings.postalArea(area.postalCode, area.name, area.municipality);
  const values = periods.map((period) => priceIn(area.postalCode, { ...view, period }).price);
  if (values.every((value) => value === null)) return [heading, note(strings.trendNoPrices)];

  const describe = (period: string) =>
    `${strings.period(period)}: ${describePrice(area.postalCode, { ...view, period })}`;
  // Doubles as the read-out while the pointer is over the chart.
  const caption = note(describe(view.period));
  const total = document.createElement('p');
  total.className = 'price-total';

  const scale = priceScale(values.filter((value) => value !== null));
  const x = (index: number) =>
    PLOT.left + ((PLOT.right - PLOT.left) * index) / Math.max(1, periods.length - 1);
  const y = (price: number) =>
    PLOT.bottom - ((price - scale.min) / (scale.max - scale.min)) * (PLOT.bottom - PLOT.top);
  const points = values.map((value, index) =>
    value === null ? null : { x: x(index), y: y(value) },
  );

  const svg = svgElement('svg', { viewBox: `0 0 ${WIDTH} ${HEIGHT}`, role: 'img' });
  svg.setAttribute('aria-label', strings.trendLabel(strings.dwellingTypes[type], measure.label));
  for (const tick of scale.ticks) {
    svg.append(
      svgElement('line', {
        x1: PLOT.left,
        x2: PLOT.right,
        y1: y(tick),
        y2: y(tick),
        class: 'trend-grid',
      }),
      svgText(tick.toLocaleString(locale), PLOT.left - 5, y(tick) + 3, 'end'),
    );
  }
  svg.append(
    svgText(strings.period(periods[0] ?? ''), PLOT.left, HEIGHT - 4, 'start'),
    svgText(strings.period(periods.at(-1) ?? ''), PLOT.right, HEIGHT - 4, 'end'),
  );
  // Years without a price leave a gap rather than a made-up line.
  for (const run of runs(points)) {
    const [first] = run;
    if (run.length === 1 && first) svg.append(dot(first, 2.5));
    else {
      const d = run.map(
        (point, i) => `${i ? 'L' : 'M'}${point.x.toFixed(1)} ${point.y.toFixed(1)}`,
      );
      svg.append(svgElement('path', { d: d.join(''), class: 'trend-line', stroke: color }));
    }
  }

  const crosshair = svgElement('line', { y1: PLOT.top, y2: PLOT.bottom, class: 'trend-crosshair' });
  const marker = dot({ x: 0, y: 0 }, 4);
  marker.setAttribute('class', 'trend-marker');
  svg.append(crosshair, marker);
  function mark(index: number): void {
    const period = periods[index];
    if (period === undefined) return;
    caption.textContent = describe(period);
    total.textContent = describeTotal(area.postalCode, { ...view, period }) ?? '';
    total.hidden = total.textContent === '';
    crosshair.setAttribute('x1', String(x(index)));
    crosshair.setAttribute('x2', String(x(index)));
    const point = points[index];
    marker.style.display = point ? '' : 'none';
    marker.setAttribute('cx', String(point?.x ?? 0));
    marker.setAttribute('cy', String(point?.y ?? 0));
  }
  svg.addEventListener('pointermove', (event) => {
    const { left, width } = svg.getBoundingClientRect();
    const position = (((event.clientX - left) / width) * WIDTH - x(0)) / (x(1) - x(0));
    mark(Math.min(periods.length - 1, Math.max(0, Math.round(position))));
  });
  const selected = periods.indexOf(view.period);
  svg.addEventListener('pointerleave', () => mark(selected));
  mark(selected);

  return [
    heading,
    caption,
    total,
    svg,
    table(periods, (period) => describePrice(area.postalCode, { ...view, period })),
  ];
}

const color = prices.trendColor;

/** Every value as text, newest first, for those who cannot use the chart. */
function table(periods: readonly string[], describe: (period: string) => string): HTMLElement {
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = strings.trendTable;
  const element = document.createElement('table');
  for (const period of periods.toReversed()) {
    const row = element.insertRow();
    const header = document.createElement('th');
    header.scope = 'row';
    header.textContent = strings.period(period);
    row.append(header);
    row.insertCell().textContent = describe(period);
  }
  details.append(summary, element);
  return details;
}

/** Clean tick values that enclose the prices, with two to four intervals. */
export function priceScale(values: readonly number[]): {
  readonly min: number;
  readonly max: number;
  readonly ticks: readonly number[];
} {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const rough = Math.max((high - low) / 3, high / 100);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = ([1, 2, 5].find((factor) => factor * power >= rough) ?? 10) * power;
  const first = Math.floor(low / step);
  const last = Math.max(Math.ceil(high / step), first + 1);
  const ticks = Array.from({ length: last - first + 1 }, (_, i) =>
    Number(((first + i) * step).toFixed(2)),
  );
  return { min: ticks[0] ?? 0, max: ticks.at(-1) ?? 1, ticks };
}

function runs(points: readonly (Point | null)[]): Point[][] {
  const result: Point[][] = [[]];
  for (const point of points) {
    if (point) result.at(-1)?.push(point);
    else result.push([]);
  }
  return result.filter((run) => run.length > 0);
}

function note(text: string): HTMLParagraphElement {
  const element = document.createElement('p');
  element.className = 'note';
  element.textContent = text;
  return element;
}

function dot({ x, y }: Point, radius: number): SVGElement {
  return svgElement('circle', { cx: x, cy: y, r: radius, fill: color });
}

function svgText(text: string, x: number, y: number, anchor: 'start' | 'end'): SVGElement {
  const element = svgElement('text', { x, y, 'text-anchor': anchor });
  element.textContent = text;
  return element;
}

function svgElement(name: string, attributes: Record<string, string | number>): SVGElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}
