import { prices } from '../config';
import { colorLegend } from '../layers/legend';
import { hatchingCss } from '../map/hatching';
import { strings } from '../strings';
import type { Measure } from './measures';
import { createTrend } from './trend';
import type { PostalAreaProperties } from './types';
import { colorScale } from './scale';
import type { PriceView } from './view';

export interface PricePanel {
  readonly element: HTMLElement;
  readonly view: PriceView;
  /** The area whose price history is shown. */
  showTrend(area: PostalAreaProperties | null): void;
}

/** Selectors for what to show, with the matching legend. */
export function createPricePanel(
  measures: readonly [Measure, ...Measure[]],
  onViewChange: (view: PriceView) => void,
): PricePanel {
  const measureSelect = select(strings.priceMeasure);
  const typeSelect = select(strings.dwellingType);
  const periodSelect = select(strings.pricePeriod);
  const size = document.createElement('input');
  size.type = 'number';
  size.min = '1';
  size.max = String(prices.maxSizeM2);
  size.step = 'any';
  size.placeholder = strings.dwellingSizeHint;
  const sizeLabel = document.createElement('label');
  sizeLabel.className = 'price-size';
  sizeLabel.append(strings.dwellingSize, size);
  const legend = document.createElement('div');
  const note = document.createElement('p');
  note.className = 'note';
  const trend = createTrend();
  let trendArea: PostalAreaProperties | null = null;
  let view = latest(measures[0], null);

  function onChange(next: PriceView): void {
    trend.update(trendArea, next);
    onViewChange(next);
  }

  measureSelect.append(...measures.map(({ id, label }) => option(id, label)));

  function showLegend(): void {
    legend.replaceChildren(priceLegend(view));
  }

  /** Fills the controls for a newly chosen measure. */
  function showMeasure(): void {
    const { measure } = view;
    typeSelect.replaceChildren(
      ...measure.types.map((type) => option(type, strings.dwellingTypes[type])),
    );
    typeSelect.value = view.type;
    periodSelect.replaceChildren(
      ...measure.table.periods.toReversed().map((period) => option(period, strings.period(period))),
    );
    periodSelect.value = view.period;
    showLegend();
    note.textContent = measure.note ?? '';
    note.hidden = measure.note === undefined;
  }

  measureSelect.addEventListener('input', () => {
    const measure = measures.find(({ id }) => id === measureSelect.value);
    if (!measure) return;
    view = latest(measure, view);
    showMeasure();
    onChange(view);
  });
  typeSelect.addEventListener('input', () => {
    const type = view.measure.types.find((candidate) => candidate === typeSelect.value);
    if (type) view = { ...view, type };
    showLegend();
    onChange(view);
  });
  periodSelect.addEventListener('input', () => {
    view = { ...view, period: periodSelect.value };
    onChange(view);
  });

  size.addEventListener('input', () => {
    const sizeM2 = Number(size.value);
    const isValid = sizeM2 >= 1 && sizeM2 <= prices.maxSizeM2;
    view = { ...view, sizeM2: isValid ? sizeM2 : null };
    onChange(view);
  });

  showMeasure();
  trend.update(trendArea, view);
  const element = document.createElement('div');
  element.className = 'price-controls';
  const history = document.createElement('details');
  const historyTitle = document.createElement('summary');
  historyTitle.textContent = strings.trendTitle;
  history.append(historyTitle, trend.element);
  const choices = document.createElement('div');
  choices.className = 'price-type';
  choices.append(typeSelect, periodSelect);
  element.append(measureSelect, choices, sizeLabel, legend, note, history);
  return {
    element,
    get view() {
      return view;
    },
    showTrend(area) {
      trendArea = area;
      trend.update(area, view);
    },
  };
}

/** The newest period, keeping the size, and the dwelling type if the measure has it. */
function latest(measure: Measure, previous: PriceView | null): PriceView {
  const type = measure.types.find((candidate) => candidate === previous?.type) ?? measure.types[0];
  const period = measure.table.periods.at(-1);
  if (type === undefined || period === undefined) throw new Error(`"${measure.id}" is empty`);
  return { measure, type, period, sizeM2: previous?.sizeM2 ?? null };
}

function priceLegend({ measure, type }: PriceView): HTMLElement {
  const { opacity, noDataColor } = prices;
  const { breaks, colors } = colorScale(measure, type);
  const { formatPrice } = measure;
  const number = (price: number) => formatPrice(price).replace(/([.,]00)? .*/, '');
  const labels = colors.map((_, index) => {
    const from = breaks[index - 1];
    const to = breaks[index];
    if (from === undefined) return strings.priceBelow(number(to ?? 0));
    return to === undefined ? strings.priceFrom(number(from)) : `${number(from)}–${number(to)}`;
  });
  return colorLegend([
    ...colors.map((color, index) => ({ color, opacity, label: labels[index] ?? '' })),
    {
      color: hatchingCss(noDataColor),
      label: strings.noPriceLegend,
    },
  ]);
}

function select(label: string): HTMLSelectElement {
  const element = document.createElement('select');
  element.setAttribute('aria-label', label);
  return element;
}

function option(value: string, text: string): HTMLOptionElement {
  const element = document.createElement('option');
  element.value = value;
  element.textContent = text;
  return element;
}
