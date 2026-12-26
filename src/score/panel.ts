import { score as config } from '../config';
import type { LonLat } from '../geo';
import { colorLegend } from '../layers/legend';
import { hatchingCss } from '../map/hatching';
import type { ColorScale } from '../quantiles';
import { locale } from '../language';
import { strings } from '../strings';
import { formatDate, isInRange, weekdayName, type DateRange } from '../time';
import type { CarStatus } from './carTimes';
import type { CriterionSettings } from './scoring';
import {
  areValidLimits,
  isWholeUpTo,
  amenities,
  nature,
  type Amenity,
  type CarSettings,
  type CriterionId,
  type Destination,
  type PriceKind,
  type PriceSettings,
  type ScoreSettings,
} from './settings';
import type { DwellingType } from '../prices/types';
import type { SourceInfo } from './sources';
import type { TripText } from './trips';
import { scoredServices } from './types';
import type { PartText } from './view';

/** A ranked place in the list of the best ones. */
export interface BestEntry {
  readonly cell: string;
  readonly name: string;
  readonly score: number;
  /** Whether its price is an estimate. */
  readonly isEstimate: boolean;
}

export interface SelectedPlace {
  readonly title: string;
  readonly result: string;
  readonly parts: readonly PartText[];
  /** Where its trips start. */
  readonly position?: LonLat;
  /** Goes below the title. */
  readonly facts?: string;
  /**
   * Controls with a state of their own, such as a text field. While the same element is
   * given again it stays in place, with its focus and what is being typed.
   */
  readonly controls?: HTMLElement;
  /** Goes last. */
  readonly actions?: readonly HTMLElement[];
}

export type RequestStatus = CarStatus;
/** Ways to reach a destination. */
export type TravelMode = 'transit' | 'car';

interface Handlers {
  onClose(): void;
  onReset(): void;
  /** Start or stop waiting for a click on the map. */
  onAdding(adding: boolean): void;
  /** Only days within the range are passed on. */
  onDate(date: string): void;
  onRemove(id: string): void;
  onDestination(id: string, change: Partial<Pick<Destination, 'name' | 'time'>>): void;
  /** Which ways of getting there count. */
  onTravel(id: string, by: Readonly<Record<TravelMode, boolean>>): void;
  onTransit(id: string, change: Partial<CriterionSettings>): void;
  onCar(id: string, change: Partial<CarSettings>): void;
  onNearby(amenity: Amenity, change: Partial<CriterionSettings>): void;
  /** A criterion was added or removed. */
  onSwitch(id: CriterionId, enabled: boolean): void;
  onPrice(change: Partial<Omit<PriceSettings, 'kind' | 'type'>>): void;
  onAvailability(change: Partial<CriterionSettings>): void;
  onPriceChoice(kind: PriceKind, type: DwellingType): void;
  onRetry(id: string, by: TravelMode): void;
  onBest(cell: string): void;
  onDeselect(): void;
  onRetryTrips(): void;
}

/** Parts of the panel, of which one is shown at a time. */
const tabs = ['homes', 'areas', 'criteria'] as const;
export type PanelTab = (typeof tabs)[number];

export interface ScorePanel {
  showTab(tab: PanelTab): void;
  /** Rebuilds destinations and criteria. Loses focus, so not for every change. */
  showSettings(
    settings: ScoreSettings,
    /** The timetable's day in use. */
    date: string,
    typesFor: (kind: PriceKind) => readonly DwellingType[],
  ): void;
  showAdding(adding: boolean): void;
  showSources(sources: readonly SourceInfo[]): void;
  showStatus(id: string, by: TravelMode, status: RequestStatus): void;
  /** `message` stands in for the results when there are none; `hint` goes with them. */
  showResults(
    best: readonly BestEntry[],
    scale: ColorScale | null,
    message: string | null,
    hint: string | null,
  ): void;
  /** Whether each of the best places, by cell, holds when weights change a little. */
  showStability(verdicts: ReadonlyMap<string, string>): void;
  showSelected(place: SelectedPlace | null): void;
  /** Trips of the selected place. */
  showTrips(trips: readonly TripText[], canRetry: boolean): void;
}

/** Fills `container` with the controls and results of the area score. */
export function createScorePanel(
  container: HTMLElement,
  dates: DateRange,
  hasCarTimes: boolean,
  handlers: Handlers,
  /** Filled by whoever adds homes. */
  homes: HTMLElement = element('div'),
  /** Chooses among saved settings. */
  profiles: HTMLElement = element('div'),
): ScorePanel {
  const destinations = element('div', 'score-list');
  const destinationNote = element('p', 'note');
  const dateInput = document.createElement('input');
  dateInput.type = 'date';
  dateInput.required = true;
  dateInput.min = dates.min;
  dateInput.max = dates.max;
  const weekday = element('span', 'note');
  const dateLabel = labelled(strings.timetableDate, dateInput);
  dateLabel.className = 'timetable-date';
  dateLabel.append(weekday);
  const dateProblem = element('p', 'warning');
  dateProblem.textContent = strings.invalidDate(formatDate(dates.min), formatDate(dates.max));
  function showDate(): void {
    // Typing can bypass the date field's own limits.
    const isValid = isInRange(dateInput.value, dates);
    dateProblem.hidden = isValid;
    dateInput.setAttribute('aria-invalid', String(!isValid));
    weekday.textContent = isValid ? weekdayName(dateInput.value) : '';
  }
  dateInput.addEventListener('input', () => {
    showDate();
    if (dateProblem.hidden) handlers.onDate(dateInput.value);
  });
  const add = button('', () => handlers.onAdding(!isAdding));
  const criteria = element('div', 'score-list');
  /** Offers the criteria that are not in use. */
  const more = document.createElement('select');
  more.className = 'add-criterion';
  more.setAttribute('aria-label', strings.addCriterion);
  more.addEventListener('change', () => {
    const id = more.value as CriterionId;
    handlers.onSwitch(id, true);
    const added = rows.get(id);
    added?.querySelector('details')?.setAttribute('open', '');
    added?.querySelector('input')?.focus();
  });
  const rows = new Map<CriterionId, HTMLElement>();
  const results = element('div', 'score-list');
  const selected = element('section', 'score-selected');
  selected.hidden = true;
  /** Filled apart from the rest of the details, as trips come later. */
  const trips = element('div', 'trips');
  let isAdding = false;
  let isFull = false;
  const statuses = new Map<string, HTMLElement>();
  /** Of the best places, by cell. */
  const verdicts = new Map<string, HTMLElement>();
  const stabilityNote = note(strings.stabilityNote);

  const header = element('header');
  const title = heading('h2', strings.scoreTitle);
  const close = button('×', handlers.onClose);
  close.setAttribute('aria-label', strings.closeScore);
  close.className = 'close';
  header.append(title, close);

  const sources = document.createElement('details');
  sources.className = 'sources';
  const sourceSummary = document.createElement('summary');
  const sourceList = document.createElement('dl');
  sources.append(sourceSummary, sourceList);

  const body = element('div', 'score-body');
  const settingsPart = element('div');
  settingsPart.append(
    section(strings.destinations, destinations, dateLabel, dateProblem, destinationNote, add),
    section(strings.criteria, criteria, more, button(strings.resetScore, handlers.onReset)),
    sources,
  );
  const parts: Readonly<Record<PanelTab, HTMLElement>> = {
    homes,
    areas: section(strings.bestPlaces, results),
    criteria: settingsPart,
  };
  const tabList = element('div', 'tabs');
  tabList.setAttribute('role', 'tablist');
  const tabButtons = tabs.map((tab, index) => {
    const created = button(strings.scoreTabs[tab], () => showTab(tab));
    created.id = `score-tab-${tab}`;
    created.setAttribute('role', 'tab');
    created.setAttribute('aria-controls', `score-part-${tab}`);
    parts[tab].id = `score-part-${tab}`;
    parts[tab].setAttribute('role', 'tabpanel');
    parts[tab].setAttribute('aria-labelledby', created.id);
    created.addEventListener('keydown', ({ key }) => {
      const step = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
      const next = tabs[(index + step + tabs.length) % tabs.length];
      if (step === 0 || next === undefined) return;
      showTab(next);
      tabButtons.find(({ id }) => id === `score-tab-${next}`)?.focus();
    });
    return created;
  });
  tabList.append(...tabButtons);
  function showTab(tab: PanelTab): void {
    for (const [index, each] of tabs.entries()) {
      parts[each].hidden = each !== tab;
      const own = tabButtons[index];
      own?.setAttribute('aria-selected', String(each === tab));
      if (own) own.tabIndex = each === tab ? 0 : -1;
    }
    body.scrollTop = 0;
  }
  body.append(...tabs.map((tab) => parts[tab]));
  showTab('areas');
  container.replaceChildren(header, profiles, tabList, body, selected);

  function showAdd(): void {
    add.textContent = isAdding ? strings.cancelAdding : strings.addDestination;
    add.disabled = isFull;
    destinationNote.textContent = isAdding
      ? strings.clickDestination
      : isFull
        ? strings.maxDestinations(config.maxDestinations)
        : strings.arrivalNote;
  }

  return {
    showTab,
    showSettings(settings, date, typesFor) {
      dateInput.value = date;
      showDate();
      isFull = settings.destinations.length >= config.maxDestinations;
      showAdd();
      statuses.clear();
      destinations.replaceChildren(
        ...settings.destinations.map((destination) => {
          const { id } = destination;
          const status = { transit: element('div'), car: element('div') };
          for (const by of ['transit', 'car'] as const) {
            status[by].className = 'score-status';
            statuses.set(`${by} ${id}`, status[by]);
          }
          return destinationCard(destination, status, hasCarTimes, handlers);
        }),
      );
      const { nearby, price, availability } = settings;
      rows.clear();
      const row = (
        id: CriterionId,
        label: string,
        rest: Omit<Row, 'id' | 'heading' | 'label' | 'onRemove'>,
      ): HTMLElement[] => {
        if (!rest.settings.enabled) return [];
        const onRemove = () => {
          handlers.onSwitch(id, false);
          more.focus();
        };
        const created = criterionRow({ id, label, heading: label, onRemove, ...rest });
        rows.set(id, created);
        return [created];
      };
      criteria.replaceChildren(
        ...amenities.flatMap((amenity) =>
          row(amenity, strings.amenities[amenity], {
            settings: nearby[amenity],
            unit: strings.metresUnit,
            step: 50,
            extra:
              amenity === 'daycare' || amenity === 'school'
                ? [note(strings.amenityNotes[amenity])]
                : [],
            onChange: (change) => handlers.onNearby(amenity, change),
          }),
        ),
        ...(amenities.some((amenity) => nearby[amenity].enabled) ? [note(strings.walkNote)] : []),
        choiceCard(priceChoice(price, typesFor, handlers.onPriceChoice)),
        ...row('price', strings.scorePrice, {
          settings: price,
          unit: strings.priceUnit(price.kind),
          step: price.kind === 'sale' ? 50 : 0.5,
          extra: [estimateSwitch(price.estimate, handlers.onPrice)],
          onChange: handlers.onPrice,
        }),
        ...row('availability', strings.availability, {
          settings: availability,
          isHigherBetter: true,
          unit: strings.availabilityUnit[price.kind],
          step: 1,
          extra: [note(strings.availabilityNote[price.kind])],
          onChange: handlers.onAvailability,
        }),
      );
      fillChoice(more, (id) => !rows.has(id));
    },
    showAdding(adding) {
      isAdding = adding;
      showAdd();
    },
    showSources(list) {
      sourceSummary.textContent = strings.sourceSummary(
        list.some(({ isFailing }) => isFailing),
        list[0]?.place === 'online',
      );
      const hasFailing = list.some(({ isFailing }) => isFailing);
      if (hasFailing !== sources.classList.contains('is-failing')) {
        sources.classList.toggle('is-failing', hasFailing);
        // A problem shows whichever part is open.
        if (hasFailing) body.prepend(sources);
        else settingsPart.append(sources);
      }
      sourceList.replaceChildren(...list.flatMap(sourceRow));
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
      verdicts.clear();
      if (message !== null) {
        const text = element('p', 'note');
        text.textContent = message;
        results.replaceChildren(text);
        return;
      }
      const list = document.createElement('ol');
      list.append(
        ...best.map(({ cell, name, score, isEstimate }) => {
          const go = button('', () => handlers.onBest(cell));
          const value = document.createElement('strong');
          value.textContent = String(Math.round(score));
          const place = element('span');
          place.append(name);
          if (isEstimate) {
            const estimate = element('small');
            estimate.textContent = strings.priceEstimated;
            place.append(' ', estimate);
          }
          const verdict = element('small', 'verdict');
          place.append(verdict);
          verdicts.set(cell, verdict);
          go.append(place, value);
          const item = document.createElement('li');
          item.append(go);
          return item;
        }),
      );
      const note = element('p', 'note');
      note.textContent = hint;
      stabilityNote.hidden = true;
      results.replaceChildren(
        ...(hint === null ? [] : [note]),
        ...(best.length > 0 ? [list, stabilityNote] : []),
        legend(scale),
      );
    },
    showStability(texts) {
      for (const [cell, text] of texts) {
        const verdict = verdicts.get(cell);
        if (verdict) verdict.textContent = text;
      }
      stabilityNote.hidden = false;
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
      const actions = element('div', 'actions');
      actions.append(...(place.actions ?? []));
      const { controls } = place;
      for (const child of [...selected.children]) if (child !== controls) child.remove();
      if (controls && !controls.parentElement) selected.append(controls);
      selected.prepend(top, ...(place.facts === undefined ? [] : [note(place.facts)]), result);
      selected.append(partTable(place.parts), trips, ...(place.actions ? [actions] : []));
    },
    showTrips(list, canRetry) {
      trips.replaceChildren(
        ...list.flatMap(({ title, legs, remark }) => {
          const heading = element('p', 'mode');
          heading.textContent = title;
          const legList = document.createElement('ul');
          legList.append(
            ...legs.map(({ text, color }) => {
              const item = document.createElement('li');
              item.textContent = text;
              if (color !== null) item.style.setProperty('--line', color);
              return item;
            }),
          );
          return [
            heading,
            ...(legs.length > 0 ? [legList] : []),
            ...(remark === null ? [] : [note(remark)]),
          ];
        }),
        ...(canRetry ? [button(strings.retry, handlers.onRetryTrips)] : []),
      );
    },
  };
}

/** A destination with how to get there, and what matters about each way in use. */
function destinationCard(
  { id, name, time, transit, car }: Destination,
  status: Readonly<Record<TravelMode, HTMLElement>>,
  hasCarTimes: boolean,
  handlers: Handlers,
): HTMLElement {
  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.value = name;
  nameInput.maxLength = 40;
  nameInput.setAttribute('aria-label', strings.destinationName);
  // On change rather than input, because the name is repeated in other labels.
  nameInput.addEventListener('change', () => {
    handlers.onDestination(id, { name: nameInput.value.trim() || name });
  });
  const remove = button('×', () => handlers.onRemove(id));
  remove.className = 'close';
  remove.setAttribute('aria-label', strings.removeDestination(name));
  const top = element('header');
  top.append(nameInput, remove);

  const travel = select(strings.travelTo(name), [
    ['transit', strings.travelBy.transit],
    ['car', hasCarTimes ? strings.travelBy.car : strings.needsEngine(strings.travelBy.car)],
    ['both', hasCarTimes ? strings.travelBy.both : strings.needsEngine(strings.travelBy.both)],
    ['none', strings.travelBy.none],
  ]);
  for (const option of travel.options)
    option.disabled = !hasCarTimes && (option.value === 'car' || option.value === 'both');
  const usesCar = car.enabled && hasCarTimes;
  travel.value = transit.enabled ? (usesCar ? 'both' : 'transit') : usesCar ? 'car' : 'none';

  const timeInput = document.createElement('input');
  timeInput.type = 'time';
  timeInput.required = true;
  timeInput.value = time;
  timeInput.setAttribute('aria-label', strings.arrivalTime(name));
  timeInput.addEventListener('input', () => {
    if (timeInput.value) handlers.onDestination(id, { time: timeInput.value });
  });
  const timeLabel = labelled(strings.arriveAt, timeInput);
  const choices = element('div', 'travel');
  choices.append(labelled(strings.travelByLabel, travel), timeLabel);

  const transitPart = criterionRow({
    id,
    label: strings.transitTo(name),
    heading: strings.travelBy.transit,
    settings: transit,
    unit: strings.minutesUnit,
    step: 1,
    max: config.transit.maxMinutes,
    extra: [status.transit],
    onChange: (change) => handlers.onTransit(id, change),
  });
  const carPart = criterionRow({
    id: `${id}-car`,
    label: strings.carTo(name),
    heading: strings.travelBy.car,
    settings: car,
    unit: strings.minutesUnit,
    step: 1,
    max: config.car.maxMinutes,
    extra: [status.car, allowances(car, (change) => handlers.onCar(id, change))],
    onChange: (change) => handlers.onCar(id, change),
  });

  const card = element('div', 'destination');
  card.append(top, choices, transitPart, carPart);
  function show(): void {
    const isBoth = travel.value === 'both';
    transitPart.hidden = !isBoth && travel.value !== 'transit';
    carPart.hidden = !isBoth && travel.value !== 'car';
    // Drives do not depend on the time of day.
    timeLabel.hidden = transitPart.hidden;
    card.classList.toggle('has-both', isBoth);
  }
  travel.addEventListener('input', () => {
    show();
    handlers.onTravel(id, { transit: !transitPart.hidden, car: !carPart.hidden });
  });
  show();
  return card;
}

interface Row {
  readonly id: string;
  readonly label: string;
  /** What to call it where the label would repeat what is above. */
  readonly heading: string;
  /** Not for a criterion that is switched elsewhere. */
  readonly onRemove?: () => void;
  readonly settings: CriterionSettings;
  readonly isHigherBetter?: boolean;
  readonly unit: string;
  readonly step: number;
  readonly max?: number;
  readonly extra: readonly HTMLElement[];
  onChange(change: Partial<CriterionSettings>): void;
}

/** A weight, with the limits folded under a summary of them. */
function criterionRow({
  id,
  label,
  heading: title,
  onRemove,
  settings,
  isHigherBetter = false,
  unit,
  step,
  max,
  extra,
  onChange,
}: Row): HTMLElement {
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
    max === undefined
      ? strings.invalidLimits(isHigherBetter)
      : strings.invalidLimitsUpTo(`${max} ${unit}`);
  const ruleOut = checkbox(settings.ruleOut, strings.ruleOut(isHigherBetter));
  const limits = document.createElement('details');
  const fields = element('div', 'limits');
  fields.append(labelled(strings.ideal, ideal), labelled(strings.unacceptable, unacceptable));
  limits.append(summary, fields, problem, ruleOut.label);

  const row = element('div', 'criterion');
  const rest = element('div', 'score-list');
  rest.append(...extra, weightLabel, limits);
  const name = element('p', 'mode');
  name.textContent = title;
  const top = element('header');
  top.append(name);
  if (onRemove) {
    const remove = button('×', onRemove);
    remove.className = 'close';
    remove.setAttribute('aria-label', strings.removeCriterion(label));
    top.append(remove);
  }
  row.append(top, rest);

  let used = { ideal: settings.ideal, unacceptable: settings.unacceptable };
  function show(): void {
    weightValue.textContent = weight.value;
    summary.textContent = strings.limits(
      used.ideal.toLocaleString(locale),
      used.unacceptable.toLocaleString(locale),
      unit,
      ruleOut.input.checked ? strings.ruledOut(isHigherBetter) : '',
    );
  }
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
      const isValid =
        areValidLimits(next, isHigherBetter) && next.unacceptable <= (max ?? Infinity);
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

/** Lists the criteria that can be added, by kind. Hidden when there are none left. */
function fillChoice(choice: HTMLSelectElement, isOffered: (id: CriterionId) => boolean): void {
  const prompt = document.createElement('option');
  prompt.value = '';
  prompt.textContent = strings.addCriterion;
  prompt.disabled = prompt.hidden = true;
  const { nature: ofNature, services, housing } = strings.criterionGroups;
  const groups: readonly (readonly [string, readonly (readonly [CriterionId, string])[]])[] = [
    [ofNature, nature.map((id) => [id, strings.amenities[id]])],
    [services, scoredServices.map((id) => [id, strings.amenities[id]])],
    [
      housing,
      [
        ['price', strings.scorePrice],
        ['availability', strings.availability],
      ],
    ],
  ];
  choice.replaceChildren(
    prompt,
    ...groups.flatMap(([title, criteria]) => {
      const group = document.createElement('optgroup');
      group.label = title;
      group.append(
        ...criteria.flatMap(([id, text]) => {
          if (!isOffered(id)) return [];
          const option = document.createElement('option');
          option.value = id;
          option.textContent = text;
          return [option];
        }),
      );
      return group.children.length > 0 ? [group] : [];
    }),
  );
  choice.value = '';
  choice.hidden = choice.options.length === 1;
}

function estimateSwitch(
  estimate: boolean,
  onChange: (change: Pick<PriceSettings, 'estimate'>) => void,
): HTMLElement {
  const { input, label } = checkbox(estimate, strings.estimatePrices);
  input.addEventListener('input', () => onChange({ estimate: input.checked }));
  return label;
}

function sourceRow({ what, place, detail, isFailing }: SourceInfo): HTMLElement[] {
  const term = element('dt');
  const badge = element('span', `badge badge-${isFailing ? 'failing' : place}`);
  badge.textContent = isFailing ? strings.sourceFailing : strings.sourcePlaces[place];
  term.append(what, badge);
  const description = element('dd');
  description.textContent = detail;
  return [term, description];
}

function partTable(parts: readonly PartText[]): HTMLElement {
  const table = document.createElement('table');
  for (const { label, value, points } of parts) {
    const row = table.insertRow();
    const header = document.createElement('th');
    header.scope = 'row';
    header.textContent = label;
    row.append(header);
    row.insertCell().textContent = value;
    row.insertCell().textContent = points;
  }
  return table;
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

/** What price and availability are about. */
function choiceCard(choice: HTMLElement): HTMLElement {
  const card = element('div', 'criterion');
  const title = element('p', 'mode');
  title.textContent = strings.lookingFor;
  card.append(title, choice);
  return card;
}

function priceChoice(
  { kind, type }: ScoreSettings['price'],
  typesFor: (kind: PriceKind) => readonly DwellingType[],
  onChoice: Handlers['onPriceChoice'],
): HTMLElement {
  const kinds = select(strings.priceMeasure, [
    ['sale', strings.toGet.sale],
    ['rent', strings.toGet.rent],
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
