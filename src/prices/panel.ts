import { prices } from '../config';
import { colorLegend } from '../layers/legend';
import { strings } from '../strings';
import type { Measure } from './measures';
import type { PriceView } from './view';

export interface PricePanel {
  readonly element: HTMLElement;
  readonly view: PriceView;
}

/** Selectors for what to show, with the matching legend. */
export function createPricePanel(
  measures: readonly [Measure, ...Measure[]],
  onChange: (view: PriceView) => void,
): PricePanel {
  const measureSelect = select(strings.priceMeasure);
  const typeSelect = select(strings.dwellingType);
  const periodSelect = select(strings.pricePeriod);
  const legend = document.createElement('div');
  const note = document.createElement('p');
  note.className = 'note';
  let view = latest(measures[0], null);

  measureSelect.append(...measures.map(({ id, label }) => option(id, label)));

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
    legend.replaceChildren(priceLegend(measure));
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
    onChange(view);
  });
  periodSelect.addEventListener('input', () => {
    view = { ...view, period: periodSelect.value };
    onChange(view);
  });

  showMeasure();
  const element = document.createElement('div');
  element.className = 'price-controls';
  element.append(measureSelect, typeSelect, periodSelect, legend, note);
  return {
    element,
    get view() {
      return view;
    },
  };
}

/** The newest period, keeping the dwelling type if the measure has it. */
function latest(measure: Measure, previous: PriceView | null): PriceView {
  const type = measure.types.find((candidate) => candidate === previous?.type) ?? measure.types[0];
  const period = measure.table.periods.at(-1);
  if (type === undefined || period === undefined) throw new Error(`"${measure.id}" is empty`);
  return { measure, type, period };
}

function priceLegend({ breaks, formatPrice }: Measure): HTMLElement {
  const { colors, opacity, noDataColor } = prices;
  const number = (price: number) => formatPrice(price).replace(/(\.00)? .*/, '');
  const labels = colors.map((_, index) => {
    const from = breaks[index - 1];
    const to = breaks[index];
    if (from === undefined) return strings.priceBelow(number(to ?? 0));
    return to === undefined ? strings.priceFrom(number(from)) : `${number(from)}–${number(to)}`;
  });
  return colorLegend([
    ...colors.map((color, index) => ({ color, opacity, label: labels[index] ?? '' })),
    {
      color: `repeating-linear-gradient(135deg, ${noDataColor} 0 1px, transparent 1px 4px)`,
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
