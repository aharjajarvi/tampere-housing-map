import { score as config } from '../config';
import { colorLegend } from '../layers/legend';
import { hatchingCss } from '../map/hatching';
import type { ColorScale } from '../quantiles';
import { strings } from '../strings';
import type { CarStatus } from './carTimes';
import type { CriterionSettings } from './scoring';
import {
  areValidLimits,
  isWholeUpTo,
  amenities,
  type Amenity,
  type CarSettings,
  type Destination,
  type PriceKind,
  type ScoreSettings,
} from './settings';
import type { DwellingType } from '../prices/types';

/** A ranked place in the list of the best ones. */
export interface BestEntry {
  readonly cell: string;
  readonly name: string;
  readonly score: number;
}

export interface SelectedPlace {
  readonly title: string;
  readonly result: string;
  readonly lines: readonly string[];
}

export type RequestStatus = CarStatus;
/** Ways to reach a destination. */
export type TravelMode = 'transit' | 'car';

interface Handlers {
  onClose(): void;
  onReset(): void;
  /** Start or stop waiting for a click on the map. */
  onAdding(adding: boolean): void;
  onRemove(id: string): void;
  onDestination(id: string, change: Partial<Pick<Destination, 'name' | 'time'>>): void;
  onTransit(id: string, change: Partial<CriterionSettings>): void;
  onCar(id: string, change: Partial<CarSettings>): void;
  onNearby(amenity: Amenity, change: Partial<CriterionSettings>): void;
  onPrice(change: Partial<CriterionSettings>): void;
  onPriceChoice(kind: PriceKind, type: DwellingType): void;
  onRetry(id: string, by: TravelMode): void;
  onBest(cell: string): void;
  onDeselect(): void;
}

export interface ScorePanel {
  /** Rebuilds destinations and criteria. Loses focus, so not for every change. */
  showSettings(
    settings: ScoreSettings,
    typesFor: (kind: PriceKind) => readonly DwellingType[],
  ): void;
  showAdding(adding: boolean): void;
  showStatus(id: string, by: TravelMode, status: RequestStatus): void;
  /** `message` stands in for the results when there are none; `hint` goes with them. */
  showResults(
    best: readonly BestEntry[],
    scale: ColorScale | null,
    message: string | null,
    hint: string | null,
  ): void;
  showSelected(place: SelectedPlace | null): void;
}

/** Fills `container` with the controls and results of the area score. */
export function createScorePanel(
  container: HTMLElement,
  arrivalDay: string,
  hasCarTimes: boolean,
  handlers: Handlers,
): ScorePanel {
  const destinations = element('div', 'score-list');
  const destinationNote = element('p', 'note');
  const add = button('', () => handlers.onAdding(!isAdding));
  const criteria = element('div', 'score-list');
  const results = element('div', 'score-list');
  const selected = element('section', 'score-selected');
  selected.hidden = true;
  let isAdding = false;
  let isFull = false;
  const statuses = new Map<string, HTMLElement>();

  const header = element('header');
  const title = heading('h2', strings.scoreTitle);
  const close = button('×', handlers.onClose);
  close.setAttribute('aria-label', strings.closeScore);
  close.className = 'close';
  header.append(title, close);

  const body = element('div', 'score-body');
  body.append(
    section(strings.destinations, destinations, destinationNote, add),
    section(strings.criteria, criteria, button(strings.resetScore, handlers.onReset)),
    section(strings.bestPlaces, results),
  );
  container.replaceChildren(header, body, selected);

  function showAdd(): void {
    add.textContent = isAdding ? strings.cancelAdding : strings.addDestination;
    add.disabled = isFull;
    destinationNote.textContent = isAdding
      ? strings.clickDestination
      : isFull
        ? strings.maxDestinations(config.maxDestinations)
        : strings.arrivalNote(arrivalDay);
  }

  return {
    showSettings(settings, typesFor) {
      isFull = settings.destinations.length >= config.maxDestinations;
      showAdd();
      destinations.replaceChildren(
        ...settings.destinations.map((destination) => destinationRow(destination, handlers)),
      );
      statuses.clear();
      criteria.replaceChildren(
        ...settings.destinations.flatMap(({ id, name, transit, car }) => {
          const status = element('div', 'score-status');
          statuses.set(`transit ${id}`, status);
          const carStatus = element('div', 'score-status');
          statuses.set(`car ${id}`, carStatus);
          const transitRow = criterionRow({
            id,
            label: strings.transitTo(name),
            settings: transit,
            unit: strings.minutesUnit,
            step: 1,
            max: 60,
            extra: [status],
            onChange: (change) => handlers.onTransit(id, change),
          });
          const carRow = criterionRow({
            id: `${id}-car`,
            label: strings.carTo(name),
            settings: car,
            isAvailable: hasCarTimes,
            unit: strings.minutesUnit,
            step: 1,
            max: config.car.maxMinutes,
            extra: [carStatus, allowances(car, (change) => handlers.onCar(id, change))],
            onChange: (change) => handlers.onCar(id, change),
          });
          return [transitRow, carRow];
        }),
        ...amenities.map((amenity) =>
          criterionRow({
            id: amenity,
            label: strings.amenities[amenity],
            settings: settings.nearby[amenity],
            unit: strings.metresUnit,
            step: 50,
            extra: [],
            onChange: (change) => handlers.onNearby(amenity, change),
          }),
        ),
        criterionRow({
          id: 'price',
          label: strings.scorePrice,
          settings: settings.price,
          unit: strings.priceUnit(settings.price.kind),
          step: settings.price.kind === 'sale' ? 50 : 0.5,
          extra: [priceChoice(settings.price, typesFor, handlers.onPriceChoice)],
          onChange: handlers.onPrice,
        }),
        note(strings.walkNote),
        ...(hasCarTimes || settings.destinations.length === 0
          ? []
          : [note(strings.carUnavailable)]),
      );
    },
    showAdding(adding) {
      isAdding = adding;
      showAdd();
    },
    showStatus(id, by, status) {
      const place = statuses.get(`${by} ${id}`);
      if (!place) return;
      const message = statusText(by, status);
      const text = element('p', status === 'loading' ? 'note' : 'warning');
      text.textContent = message;
      place.replaceChildren(
        ...(message === null ? [] : [text]),
        ...(status === 'failed' ? [button(strings.retry, () => handlers.onRetry(id, by))] : []),
      );
    },
    showResults(best, scale, message, hint) {
      if (message !== null) {
        const text = element('p', 'note');
        text.textContent = message;
        results.replaceChildren(text);
        return;
      }
      const list = document.createElement('ol');
      list.append(
        ...best.map(({ cell, name, score }) => {
          const go = button('', () => handlers.onBest(cell));
          const value = document.createElement('strong');
          value.textContent = String(Math.round(score));
          go.append(name, value);
          const item = document.createElement('li');
          item.append(go);
          return item;
        }),
      );
      const note = element('p', 'note');
      note.textContent = hint;
      results.replaceChildren(
        ...(hint === null ? [] : [note]),
        ...(best.length > 0 ? [list] : []),
        legend(scale),
      );
    },
    showSelected(place) {
      selected.hidden = place === null;
      if (!place) return;
      const remove = button('×', handlers.onDeselect);
      remove.setAttribute('aria-label', strings.deselectPlace);
      remove.className = 'close';
      const top = element('header');
      top.append(heading('h3', place.title), remove);
      const result = element('p');
      const strong = document.createElement('strong');
      strong.textContent = place.result;
      result.append(strong);
      selected.replaceChildren(
        top,
        result,
        ...place.lines.map((line) => {
          const text = element('p');
          text.textContent = line;
          return text;
        }),
      );
    },
  };
}

function destinationRow({ id, name, time }: Destination, handlers: Handlers): HTMLElement {
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.value = name;
  nameInput.maxLength = 40;
  nameInput.setAttribute('aria-label', strings.destinationName);
  // On change rather than input, because the names are repeated in the criteria.
  nameInput.addEventListener('change', () => {
    handlers.onDestination(id, { name: nameInput.value.trim() || name });
  });
  const timeInput = document.createElement('input');
  timeInput.type = 'time';
  timeInput.required = true;
  timeInput.value = time;
  timeInput.setAttribute('aria-label', strings.arrivalTime(name));
  timeInput.addEventListener('input', () => {
    if (timeInput.value) handlers.onDestination(id, { time: timeInput.value });
  });
  const remove = button('×', () => handlers.onRemove(id));
  remove.className = 'close';
  remove.setAttribute('aria-label', strings.removeDestination(name));
  const row = element('div', 'destination');
  row.append(nameInput, timeInput, remove);
  return row;
}

interface Row {
  readonly id: string;
  readonly label: string;
  readonly settings: CriterionSettings;
  /** When false, the criterion can only be seen to exist. */
  readonly isAvailable?: boolean;
  readonly unit: string;
  readonly step: number;
  readonly max?: number;
  readonly extra: readonly HTMLElement[];
  onChange(change: Partial<CriterionSettings>): void;
}

/** A switch and weight, with the limits folded under a summary of them. */
function criterionRow({
  id,
  label,
  settings,
  isAvailable = true,
  unit,
  step,
  max,
  extra,
  onChange,
}: Row): HTMLElement {
  const enabled = checkbox(settings.enabled && isAvailable, label);
  enabled.input.disabled = !isAvailable;
  const weight = document.createElement('input');
  weight.type = 'range';
  weight.min = String(config.weights.min);
  weight.max = String(config.weights.max);
  weight.value = String(settings.weight);
  weight.setAttribute('aria-label', strings.weightOf(label));
  const weightValue = document.createElement('output');
  const weightLabel = element('div', 'weight');
  weightLabel.append(strings.weight, weight, weightValue);

  const ideal = numberInput(settings.ideal, step, max);
  const unacceptable = numberInput(settings.unacceptable, step, max);
  const summary = document.createElement('summary');
  const problem = element('p', 'warning');
  problem.id = `score-problem-${id}`;
  problem.textContent =
    max === undefined ? strings.invalidLimits : strings.invalidLimitsUpTo(`${max} ${unit}`);
  const ruleOut = checkbox(settings.ruleOut, strings.ruleOut);
  const limits = document.createElement('details');
  const fields = element('div', 'limits');
  fields.append(labelled(strings.ideal, ideal), labelled(strings.unacceptable, unacceptable));
  limits.append(summary, fields, problem, ruleOut.label);

  const row = element('div', 'criterion');
  const rest = element('div', 'score-list');
  rest.append(...extra, weightLabel, limits);
  row.append(enabled.label, rest);

  let used = { ideal: settings.ideal, unacceptable: settings.unacceptable };
  function show(): void {
    rest.hidden = !enabled.input.checked;
    weightValue.textContent = weight.value;
    summary.textContent = strings.limits(
      used.ideal.toLocaleString('en-GB'),
      used.unacceptable.toLocaleString('en-GB'),
      unit,
      ruleOut.input.checked,
    );
  }
  enabled.input.addEventListener('input', () => {
    show();
    onChange({ enabled: enabled.input.checked });
  });
  weight.addEventListener('input', () => {
    show();
    onChange({ weight: Number(weight.value) });
  });
  ruleOut.input.addEventListener('input', () => {
    show();
    onChange({ ruleOut: ruleOut.input.checked });
  });
  for (const input of [ideal, unacceptable]) {
    input.addEventListener('input', () => {
      const next = { ideal: ideal.valueAsNumber, unacceptable: unacceptable.valueAsNumber };
      const isValid = areValidLimits(next) && next.unacceptable <= (max ?? Infinity);
      problem.hidden = isValid;
      for (const field of [ideal, unacceptable]) {
        field.setAttribute('aria-invalid', String(!isValid));
        field.setAttribute('aria-describedby', problem.id);
      }
      // Invalid limits are not used; the last valid ones stay.
      if (!isValid) return;
      used = next;
      show();
      onChange(next);
    });
  }
  problem.hidden = true;
  show();
  return row;
}

function note(text: string): HTMLElement {
  const created = element('p', 'note');
  created.textContent = text;
  return created;
}

function statusText(by: TravelMode, status: RequestStatus): string | null {
  switch (status) {
    case 'loading':
      return by === 'car' ? strings.carLoading : strings.coverageLoading;
    case 'failed':
      return by === 'car' ? strings.carFailed : strings.coverageFailed;
    case 'unreachable':
      return strings.carUnreachable;
    default:
      return null;
  }
}

/** Numbers out of range are marked and not used. */
function allowances(
  { trafficPercent, parkingMinutes }: CarSettings,
  onChange: (change: Partial<CarSettings>) => void,
): HTMLElement {
  const traffic = numberInput(trafficPercent, 5, config.maxTrafficPercent);
  const parking = numberInput(parkingMinutes, 1, config.maxParkingMinutes);
  const listen = (input: HTMLInputElement, max: number, use: (value: number) => void) =>
    input.addEventListener('input', () => {
      const isValid = isWholeUpTo(input.valueAsNumber, max);
      input.setAttribute('aria-invalid', String(!isValid));
      if (isValid) use(input.valueAsNumber);
    });
  listen(traffic, config.maxTrafficPercent, (value) => onChange({ trafficPercent: value }));
  listen(parking, config.maxParkingMinutes, (value) => onChange({ parkingMinutes: value }));
  const fields = element('div', 'limits');
  fields.append(
    labelled(strings.trafficPercent, traffic),
    labelled(strings.parkingMinutes, parking),
  );
  return fields;
}

function priceChoice(
  { kind, type }: ScoreSettings['price'],
  typesFor: (kind: PriceKind) => readonly DwellingType[],
  onChoice: Handlers['onPriceChoice'],
): HTMLElement {
  const kinds = select(strings.priceMeasure, [
    ['sale', strings.scorePriceKinds.sale],
    ['rent', strings.scorePriceKinds.rent],
  ]);
  kinds.value = kind;
  const types = select(
    strings.dwellingType,
    typesFor(kind).map((value) => [value, strings.dwellingTypes[value]]),
  );
  types.value = type;
  const choose = () => {
    const nextKind = kinds.value === 'rent' ? 'rent' : 'sale';
    const available = typesFor(nextKind);
    const nextType = available.find((value) => value === types.value) ?? available[0];
    if (nextType) onChoice(nextKind, nextType);
  };
  kinds.addEventListener('input', choose);
  types.addEventListener('input', choose);
  const row = element('div', 'price-choice');
  row.append(kinds, types);
  return row;
}

function legend(scale: ColorScale | null): HTMLElement {
  const { opacity, ruledOutColor } = config;
  const { breaks, colors } = scale ?? { breaks: [], colors: [] };
  return colorLegend([
    ...colors.map((color, index) => {
      const from = breaks[index - 1];
      const to = breaks[index];
      const label =
        from === undefined
          ? to === undefined
            ? strings.allScores
            : strings.priceBelow(String(to))
          : to === undefined
            ? `${from}–100`
            : `${from}–${to}`;
      return { color, opacity, label };
    }),
    { color: ruledOutColor, opacity, label: strings.scoreRuledOut },
    { color: hatchingCss(config.incompleteColor), label: strings.scoreIncomplete },
  ]);
}

function element(tag: string, className?: string): HTMLElement {
  const created = document.createElement(tag);
  if (className !== undefined) created.className = className;
  return created;
}

function heading(tag: 'h2' | 'h3', text: string): HTMLElement {
  const created = document.createElement(tag);
  created.textContent = text;
  return created;
}

function section(title: string, ...content: readonly HTMLElement[]): HTMLElement {
  const created = document.createElement('section');
  created.append(heading('h3', title), ...content);
  return created;
}

function button(text: string, onClick: () => void): HTMLButtonElement {
  const created = document.createElement('button');
  created.type = 'button';
  created.textContent = text;
  created.addEventListener('click', onClick);
  return created;
}

function checkbox(checked: boolean, text: string) {
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = checked;
  const label = document.createElement('label');
  label.append(input, ` ${text}`);
  return { input, label };
}

function numberInput(value: number, step: number, max?: number): HTMLInputElement {
  const input = document.createElement('input');
  input.type = 'number';
  input.min = '0';
  if (max !== undefined) input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  return input;
}

function labelled(text: string, control: HTMLElement): HTMLLabelElement {
  const label = document.createElement('label');
  label.append(text, control);
  return label;
}

function select(
  label: string,
  options: readonly (readonly [value: string, text: string])[],
): HTMLSelectElement {
  const created = document.createElement('select');
  created.setAttribute('aria-label', label);
  created.append(
    ...options.map(([value, text]) => {
      const option = document.createElement('option');
      option.value = value;
      option.textContent = text;
      return option;
    }),
  );
  return created;
}
