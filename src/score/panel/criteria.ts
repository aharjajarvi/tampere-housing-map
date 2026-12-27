import { score as config } from '../../config';
import { button, checkbox, element, labelled, note, option, select, title } from '../../dom';
import { locale } from '../../language';
import type { DwellingType } from '../../prices/types';
import { strings } from '../../strings';
import { formatDate, isInRange, weekdayName, type DateRange } from '../../time';
import { vehicles } from '../../routing/types';
import type { StreetStatus } from '../streetTimes';
import type { CriterionSettings } from '../scoring';
import {
  amenities,
  areValidLimits,
  isInMetres,
  isWholeUpTo,
  nature,
  waysTo,
  waysUsed,
  type Allowances,
  type Amenity,
  type CriterionId,
  type Destination,
  type NearbyCriterion,
  type NearbyWay,
  type PriceKind,
  type PriceSettings,
  type ScoreSettings,
} from '../settings';
import type { SourceInfo } from '../sources';
import { sportTypes } from '../../sports/types';
import { everydayServices } from '../types';
import type { DestinationSearch } from './search';

/** Ways to reach a destination. */
export const travelModes = ['transit', ...vehicles] as const;
export type TravelMode = (typeof travelModes)[number];
export type RequestStatus = StreetStatus;

export interface CriteriaHandlers {
  onReset(): void;
  /** Only days within the range are passed on. */
  onDate(date: string): void;
  onRemove(id: string): void;
  onDestination(id: string, change: Partial<Pick<Destination, 'name' | 'time'>>): void;
  /** Which ways of getting there count. */
  onTravel(id: string, by: Readonly<Record<TravelMode, boolean>>): void;
  onTransit(id: string, change: Partial<CriterionSettings>): void;
  onBike(id: string, change: Partial<CriterionSettings>): void;
  onCar(id: string, change: Partial<CriterionSettings & Allowances>): void;
  onNearby(amenity: Amenity, change: Partial<NearbyCriterion>): void;
  /** A criterion was added or removed. */
  onSwitch(id: CriterionId, enabled: boolean): void;
  onPrice(change: Partial<Omit<PriceSettings, 'kind' | 'type'>>): void;
  onAvailability(change: Partial<CriterionSettings>): void;
  onPriceChoice(kind: PriceKind, type: DwellingType): void;
}

interface Options {
  readonly dates: DateRange;
  readonly hasStreetTimes: boolean;
  readonly hasRides: boolean;
  readonly isAlongStreets: boolean;
  readonly search: DestinationSearch;
  readonly onDone: () => void;
}

/** For those that need one. */
const amenityNotes: Readonly<Partial<Record<Amenity, string>>> = strings.amenityNotes;

/** "What matters": a card for each criterion in use, of which one is open at a time. */
export function createCriteria(
  handlers: CriteriaHandlers,
  { dates, hasStreetTimes, hasRides, isAlongStreets, search, onDone }: Options,
) {
  const heading = title('h2', strings.criteria);
  const destinations = element('div', 'score-list');
  const nearby = element('div', 'score-list');
  const home = element('div', 'score-list');
  const statuses = new Map<string, HTMLElement>();
  /** The cards by id, for opening one. */
  let cards = new Map<string, Card>();
  let openId: string | null = null;

  const dateInput = element('input');
  dateInput.type = 'date';
  dateInput.required = true;
  dateInput.min = dates.min;
  dateInput.max = dates.max;
  const weekday = element('span', 'note');
  const dateLabel = labelled(strings.timetableDate, dateInput);
  dateLabel.className = 'timetable-date';
  dateLabel.append(weekday);
  const dateProblem = element(
    'p',
    'warning',
    strings.invalidDate(formatDate(dates.min), formatDate(dates.max)),
  );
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

  const add = button(strings.addDestination, () => {
    search.element.hidden = !search.element.hidden;
    add.setAttribute('aria-expanded', String(!search.element.hidden));
    if (!search.element.hidden) search.focus();
  });
  add.setAttribute('aria-expanded', 'false');
  const full = note(strings.maxDestinations(config.maxDestinations));
  const arrivalNote = note(strings.arrivalNote);
  const walkNote = note(isAlongStreets ? strings.streetWalkNote : strings.walkNote);
  const more = {
    nearby: addChoice(strings.addNearby),
    home: addChoice(strings.addCriterion),
  };
  /** Offers what is not in use. */
  function addChoice(name: string): HTMLSelectElement {
    const choice = select(name, []);
    choice.className = 'add-criterion';
    choice.addEventListener('change', () => {
      const id = choice.value as CriterionId;
      openId = id;
      handlers.onSwitch(id, true);
      cards.get(id)?.focus();
    });
    return choice;
  }

  /** Only when something is sent out, or fails. The whole list is in "About". */
  const sourceNote = element('p');
  sourceNote.hidden = true;

  const group = (name: string, ...content: readonly HTMLElement[]) =>
    element('section', '', element('h3', '', name), ...content);
  const scale = element(
    'p',
    'weight-scale',
    element('span', 'note', strings.criteriaNote),
    element(
      'span',
      'scale',
      element('span', '', strings.little),
      element('span', '', strings.much),
    ),
  );
  const scroll = element(
    'div',
    'score-body criteria',
    group(
      strings.destinations,
      destinations,
      add,
      full,
      search.element,
      dateLabel,
      dateProblem,
      arrivalNote,
    ),
    group(strings.nearby, nearby, more.nearby, walkNote),
    group(strings.home, home, more.home),
    element('section', '', button(strings.resetScore, handlers.onReset), sourceNote),
  );
  search.element.hidden = true;
  const own = element(
    'div',
    'score-view',
    element('header', '', heading, button(strings.done, onDone, 'main')),
    scale,
    scroll,
  );

  function open(id: string | null): void {
    openId = id;
    for (const [each, card] of cards) card.setOpen(each === id);
  }

  return {
    element: own,
    heading,
    scroll,
    /** Opens the card of `id`, and closes any other. */
    open(id: string) {
      open(id);
      cards.get(id)?.element.scrollIntoView({ block: 'nearest' });
    },
    /** For naming a destination that was set on the map. */
    focusOn: (id: string) => cards.get(id)?.focus(),
    /** Rebuilds the cards. The focus stays on what it was on, if that is still there. */
    showSettings(
      settings: ScoreSettings,
      date: string,
      typesFor: (kind: PriceKind) => readonly DwellingType[],
    ) {
      const { activeElement } = document;
      const focused = activeElement instanceof HTMLElement ? activeElement.dataset.key : undefined;
      const wasHere = own.contains(activeElement);

      dateInput.value = date;
      showDate();
      const isFull = settings.destinations.length >= config.maxDestinations;
      add.hidden = isFull;
      full.hidden = !isFull;
      if (isFull) search.element.hidden = true;
      const hasTransit = settings.destinations.some(({ transit }) => transit.enabled);
      dateLabel.hidden = arrivalNote.hidden = !hasTransit;

      const { price, availability } = settings;
      statuses.clear();
      cards = new Map();
      const toggle = (id: string) => () => open(openId === id ? null : id);
      const criterion = (
        id: CriterionId,
        name: string,
        { prefix = '', ...rest }: Omit<LimitOptions, 'id' | 'name'> & { readonly prefix?: string },
        extra: readonly HTMLElement[],
        /** Goes before the limits. */
        ...first: readonly HTMLElement[]
      ): HTMLElement[] => {
        if (!rest.settings.enabled) return [];
        const card = createCard({ id, name, prefix, onToggle: toggle(id) });
        const limits = createLimits({ id, name, ...rest }, card.showLimits);
        card.line.append(createWeight(id, name, rest.settings.weight, rest.onChange));
        const remove = button(strings.remove, () => {
          handlers.onSwitch(id, false);
          (amenities.some((each) => each === id) ? more.nearby : more.home).focus();
        });
        remove.setAttribute('aria-label', strings.removeCriterion(name));
        card.body.append(...first, limits, ...extra, element('div', '', remove));
        cards.set(id, card);
        return [card.element];
      };
      destinations.replaceChildren(
        ...settings.destinations.map((destination) => {
          const { id } = destination;
          const status = {
            transit: element('div'),
            bike: element('div'),
            car: element('div'),
          };
          for (const by of travelModes) {
            status[by].className = 'score-status';
            statuses.set(`${by} ${id}`, status[by]);
          }
          const card = destinationCard(destination, status, hasStreetTimes, handlers, toggle(id));
          cards.set(id, card);
          return card.element;
        }),
      );
      nearby.replaceChildren(
        ...amenities.flatMap((amenity) => {
          const own = settings.nearby[amenity];
          const ways = waysUsed(amenity, own, hasRides);
          const change = (next: Partial<NearbyCriterion>) => handlers.onNearby(amenity, next);
          const inMetres = isInMetres(ways);
          return criterion(
            amenity,
            strings.briefAmenities[amenity],
            inMetres
              ? { settings: own, unit: strings.metresUnit, step: 50, onChange: change }
              : {
                  settings: { ...own, ...own.minutes },
                  prefix: ways.map((way) => strings.travelBy[way]).join(', ') + '.',
                  unit: strings.minutesUnit,
                  step: 1,
                  max: config.maxNearbyMinutes,
                  // Those for walks are kept, for going back to them.
                  onChange({ ideal, unacceptable, ...rest }) {
                    const minutes =
                      ideal === undefined || unacceptable === undefined
                        ? {}
                        : { minutes: { ideal, unacceptable } };
                    change({ ...rest, ...minutes });
                  },
                },
            [
              ...(ways.includes('car') ? [allowances(amenity, own, change)] : []),
              // Unless it only repeats the card's name.
              ...(strings.amenities[amenity] === strings.briefAmenities[amenity]
                ? []
                : [note(strings.amenities[amenity])]),
              ...(amenityNotes[amenity] === undefined ? [] : [note(amenityNotes[amenity])]),
            ],
            nearbyWaysChoice(amenity, ways, hasRides, (by) => change({ by })),
          );
        }),
      );
      walkNote.hidden = nearby.children.length === 0;
      home.replaceChildren(
        priceChoice(price, typesFor, handlers.onPriceChoice),
        ...criterion(
          'price',
          strings.briefPrice[price.kind],
          {
            settings: price,
            unit: strings.priceUnit(price.kind),
            step: price.kind === 'sale' ? 50 : 0.5,
            onChange: handlers.onPrice,
          },
          [estimateSwitch(price.estimate, handlers.onPrice)],
        ),
        ...criterion(
          'availability',
          strings.availability,
          {
            settings: availability,
            isHigherBetter: true,
            unit: strings.availabilityUnit[price.kind],
            step: 1,
            onChange: handlers.onAvailability,
          },
          [note(strings.availabilityNote[price.kind])],
        ),
      );
      const isOffered = (id: CriterionId) => !cards.has(id);
      fillChoice(more.nearby, strings.addNearby, isOffered, [
        [strings.criterionGroups.nature, nature.map((id) => [id, strings.amenities[id]])],
        [
          strings.criterionGroups.services,
          everydayServices.map((id) => [id, strings.amenities[id]]),
        ],
        [strings.criterionGroups.sports, sportTypes.map((id) => [id, strings.amenities[id]])],
      ]);
      fillChoice(more.home, strings.addCriterion, isOffered, [
        [
          strings.home,
          [
            ['price', strings.briefPrice[price.kind]],
            ['availability', strings.availability],
          ],
        ],
      ]);
      open(openId !== null && cards.has(openId) ? openId : null);
      if (wasHere && focused !== undefined && !own.contains(document.activeElement))
        own.querySelector<HTMLElement>(`[data-key="${CSS.escape(focused)}"]`)?.focus();
    },
    /** Folds the search away, once it has been used. */
    closeSearch() {
      search.element.hidden = true;
      add.setAttribute('aria-expanded', 'false');
    },
    showStatus(id: string, by: TravelMode, status: RequestStatus) {
      const text = statusText(by, status);
      statuses
        .get(`${by} ${id}`)
        ?.replaceChildren(
          ...(text === null ? [] : [element('p', status === 'loading' ? 'note' : 'warning', text)]),
        );
    },
    showSources(list: readonly SourceInfo[]) {
      const isFailing = list.some((source) => source.isFailing);
      const isOnline = list[0]?.place === 'online';
      sourceNote.hidden = !isFailing && !isOnline;
      sourceNote.className = isFailing ? 'warning' : 'note';
      sourceNote.textContent = strings.sourceSummary(isFailing, isOnline);
    },
  };
}

interface Card {
  readonly element: HTMLElement;
  /** Beside the name. */
  readonly line: HTMLElement;
  /** What shows only while the card is open. */
  readonly body: HTMLElement;
  /** The limits in a few words. */
  readonly showLimits: (text: string) => void;
  setOpen(isOpen: boolean): void;
  focus(): void;
}

function createCard({
  id,
  name,
  prefix = '',
  onToggle,
}: {
  readonly id: string;
  readonly name: string;
  /** Before the limits. */
  readonly prefix?: string;
  readonly onToggle: () => void;
}): Card {
  const limits = element('small');
  const toggle = button('', onToggle, 'card-name');
  toggle.append(element('span', '', name), limits);
  toggle.dataset.key = id;
  const body = element('div', 'card-body');
  body.id = `card-${id}`;
  toggle.setAttribute('aria-controls', body.id);
  const line = element('div', 'card-line', toggle);
  const card = element('div', 'criterion', line, body);
  card.dataset.id = id;
  return {
    element: card,
    line,
    body,
    showLimits(text) {
      limits.textContent = [prefix, text].filter((part) => part !== '').join(' ');
    },
    setOpen(isOpen) {
      body.hidden = !isOpen;
      toggle.setAttribute('aria-expanded', String(isOpen));
    },
    focus: () =>
      (body.querySelector<HTMLElement>('input:not([disabled]), select') ?? toggle).focus(),
  };
}

function createWeight(
  id: string,
  name: string,
  value: number,
  onChange: (change: { weight: number }) => void,
): HTMLElement {
  const input = element('input');
  input.type = 'range';
  input.min = String(config.weights.min);
  input.max = String(config.weights.max);
  input.value = String(value);
  input.dataset.key = `weight-${id}`;
  input.setAttribute('aria-label', strings.weightOf(name));
  const output = element('output', '', input.value);
  input.addEventListener('input', () => {
    output.textContent = input.value;
    onChange({ weight: Number(input.value) });
  });
  return element('span', 'weight', input, output);
}

interface LimitOptions {
  readonly id: string;
  readonly name: string;
  readonly settings: CriterionSettings;
  readonly isHigherBetter?: boolean;
  readonly unit: string;
  readonly step: number;
  readonly max?: number;
  onChange(change: Partial<CriterionSettings>): void;
}

/** The two values points are given between, and whether places beyond the latter are left out. */
function createLimits(
  { id, name, settings, isHigherBetter = false, unit, step, max, onChange }: LimitOptions,
  showLimits: (text: string) => void,
): HTMLElement {
  const ideal = numberInput(settings.ideal, step, max);
  const unacceptable = numberInput(settings.unacceptable, step, max);
  ideal.dataset.key = `ideal-${id}`;
  unacceptable.dataset.key = `unacceptable-${id}`;
  const names = strings.limitNames(isHigherBetter);
  const problem = element(
    'p',
    'warning',
    max === undefined
      ? strings.invalidLimits(isHigherBetter)
      : strings.invalidLimitsUpTo(`${max} ${unit}`),
  );
  problem.id = `score-problem-${id}`;
  problem.hidden = true;
  const ruleOut = checkbox(settings.ruleOut, '');
  ruleOut.input.dataset.key = `rule-out-${id}`;

  let used = { ideal: settings.ideal, unacceptable: settings.unacceptable };
  function show(): void {
    const text = (value: number) => `${value.toLocaleString(locale)} ${unit}`;
    ruleOut.words.textContent = strings.leaveOut(text(used.unacceptable), isHigherBetter);
    showLimits(
      ruleOut.input.checked
        ? strings.atMost(text(used.unacceptable), isHigherBetter)
        : strings.bestWithin(text(used.ideal), isHigherBetter),
    );
  }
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
  show();
  const fields = element(
    'div',
    'limits',
    labelled(`${names.ideal}, ${unit}`, ideal),
    labelled(`${names.unacceptable}, ${unit}`, unacceptable),
  );
  const own = element('div', 'score-list', fields, problem, ruleOut.label);
  own.setAttribute('role', 'group');
  own.setAttribute('aria-label', name);
  return own;
}

/** A destination with how to get there, and what matters about each way in use. */
function destinationCard(
  { id, name, time, ...settingsBy }: Destination,
  status: Readonly<Record<TravelMode, HTMLElement>>,
  hasStreetTimes: boolean,
  handlers: CriteriaHandlers,
  onToggle: () => void,
): Card {
  const isOffered = (by: TravelMode) => by === 'transit' || hasStreetTimes;
  const used = travelModes.filter((by) => settingsBy[by].enabled && isOffered(by));
  const [only] = used;
  const isSeveral = used.length > 1;
  const card = createCard({
    id,
    name,
    onToggle,
    prefix: isSeveral
      ? ''
      : only === undefined
        ? strings.travelBy.none
        : only === 'transit'
          ? strings.transitBy(time)
          : `${strings.travelBy[only]}.`,
  });

  const nameInput = element('input');
  nameInput.type = 'text';
  nameInput.value = name;
  nameInput.maxLength = 40;
  nameInput.dataset.key = `name-${id}`;
  // On change rather than input, because the name is repeated in other places.
  nameInput.addEventListener('change', () => {
    handlers.onDestination(id, { name: nameInput.value.trim() || name });
  });

  const travel = waysChoice(
    id,
    strings.travelTo(name),
    travelModes,
    (by) => used.includes(by),
    (by) => !isOffered(by),
    (chosen) =>
      handlers.onTravel(id, {
        transit: chosen.includes('transit'),
        bike: chosen.includes('bike'),
        car: chosen.includes('car'),
      }),
  );

  const timeInput = element('input');
  timeInput.type = 'time';
  timeInput.required = true;
  timeInput.value = time;
  timeInput.dataset.key = `time-${id}`;
  timeInput.setAttribute('aria-label', strings.arrivalTime(name));
  timeInput.addEventListener('input', () => {
    if (timeInput.value) handlers.onDestination(id, { time: timeInput.value });
  });
  const timeLabel = labelled(strings.arriveAt, timeInput);
  // Drives do not depend on the time of day.
  timeLabel.className = 'arrive-by';
  timeLabel.hidden = !used.includes('transit');
  card.body.append(
    labelled(strings.destinationName, nameInput),
    travel,
    timeLabel,
    ...(hasStreetTimes ? [] : [note(strings.needsEngineFor(vehicleNames()))]),
    ...(isSeveral ? [note(strings.countedApart)] : []),
  );

  /** Of each way; the closed card shows them side by side. */
  const texts = new Map<TravelMode, string>();
  const change = { transit: handlers.onTransit, bike: handlers.onBike, car: handlers.onCar };
  for (const by of used) {
    const settings = settingsBy[by];
    const max = config[by].maxMinutes;
    const criterion = by === 'transit' ? id : `${id}-${by}`;
    const label = by === 'transit' ? strings.transitTo(name) : strings.vehicleTo[by](name);
    const onChange = (next: Partial<CriterionSettings>) => change[by](id, next);
    let weight = settings.weight;
    let limits = '';
    const show = () => {
      texts.set(by, isSeveral ? strings.travelLimits[by](limits, weight) : limits);
      card.showLimits([...texts.values()].join(isSeveral ? ' · ' : ''));
    };
    const fields = createLimits(
      { id: criterion, name: label, settings, unit: strings.minutesUnit, step: 1, max, onChange },
      (text) => {
        limits = text;
        show();
      },
    );
    const slider = createWeight(criterion, label, settings.weight, (change) => {
      ({ weight } = change);
      show();
      onChange(change);
    });
    const part = element('div', 'travel-way', fields);
    if (isSeveral) part.prepend(element('div', 'card-line', strings.travelBy[by], slider));
    else card.line.append(slider);
    if (by === 'bike') part.append(note(strings.hillsNote));
    if (by === 'car')
      part.append(allowances(id, settingsBy.car, (next) => handlers.onCar(id, next)));
    card.body.append(part);
  }
  if (texts.size === 0) card.showLimits('');

  const remove = button(strings.remove, () => handlers.onRemove(id));
  remove.setAttribute('aria-label', strings.removeDestination(name));
  card.body.append(element('div', '', remove));
  card.line.after(status.transit, status.bike, status.car);
  return card;
}

const vehicleNames = () => vehicles.map((by) => strings.travelBy[by]).join(', ');

/** A switch for each way of getting there. */
function waysChoice<Way extends NearbyWay | TravelMode>(
  id: string,
  name: string,
  ways: readonly Way[],
  isUsed: (way: Way) => boolean,
  isLocked: (way: Way) => boolean,
  onChoice: (used: readonly Way[]) => void,
): HTMLElement {
  const switches = ways.map((way) => {
    const { input, label } = checkbox(isUsed(way), strings.travelBy[way]);
    input.dataset.key = `by-${way}-${id}`;
    input.disabled = isLocked(way);
    input.addEventListener('input', () =>
      onChoice(switches.flatMap((each) => (each.input.checked ? [each.way] : []))),
    );
    return { way, input, label };
  });
  const own = element(
    'div',
    'ways',
    element('span', '', strings.travelByLabel),
    ...switches.map(({ label }) => label),
  );
  own.setAttribute('role', 'group');
  own.setAttribute('aria-label', name);
  return own;
}

/** Of which the quickest counts. The last one in use cannot be switched off. */
function nearbyWaysChoice(
  amenity: Amenity,
  used: readonly NearbyWay[],
  hasRides: boolean,
  onChoice: (by: NearbyCriterion['by']) => void,
): HTMLElement {
  const choice = waysChoice(
    amenity,
    strings.travelTo(strings.briefAmenities[amenity]),
    waysTo(amenity),
    (way) => used.includes(way),
    (way) => (way !== 'walk' && !hasRides) || (used.length === 1 && used[0] === way),
    (chosen) =>
      onChoice({
        walk: chosen.includes('walk'),
        bike: chosen.includes('bike'),
        car: chosen.includes('car'),
      }),
  );
  return element(
    'div',
    'score-list',
    choice,
    ...(hasRides ? [] : [note(strings.needsWays)]),
    ...(used.length > 1 ? [note(strings.quickestCounts)] : []),
    ...(used.includes('bike') ? [note(strings.hillsNote)] : []),
  );
}

/** Lists the criteria that can be added, by kind. Hidden when there are none left. */
function fillChoice(
  choice: HTMLSelectElement,
  name: string,
  isOffered: (id: CriterionId) => boolean,
  groups: readonly (readonly [string, readonly (readonly [CriterionId, string])[]])[],
): void {
  const prompt = option('', name);
  prompt.disabled = prompt.hidden = true;
  choice.replaceChildren(
    prompt,
    ...groups.flatMap(([groupName, criteria]) => {
      const group = element('optgroup');
      group.label = groupName;
      group.append(...criteria.flatMap(([id, text]) => (isOffered(id) ? [option(id, text)] : [])));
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

function statusText(by: TravelMode, status: RequestStatus): string | null {
  switch (status) {
    case 'loading':
      return by === 'transit' ? strings.coverageLoading : strings.streetsLoading[by];
    case 'failed':
      return by === 'transit' ? strings.coverageFailed : strings.streetsFailed;
    case 'unreachable':
      return by === 'transit' ? null : strings.unreachableBy[by];
    default:
      return null;
  }
}

/** Numbers out of range are marked and not used. */
function allowances(
  id: string,
  { trafficPercent, parkingMinutes }: Allowances,
  onChange: (change: Partial<Allowances>) => void,
): HTMLElement {
  const traffic = numberInput(trafficPercent, 5, config.maxTrafficPercent);
  const parking = numberInput(parkingMinutes, 1, config.maxParkingMinutes);
  traffic.dataset.key = `traffic-${id}`;
  parking.dataset.key = `parking-${id}`;
  const listen = (input: HTMLInputElement, max: number, use: (value: number) => void) =>
    input.addEventListener('input', () => {
      const isValid = isWholeUpTo(input.valueAsNumber, max);
      input.setAttribute('aria-invalid', String(!isValid));
      if (isValid) use(input.valueAsNumber);
    });
  listen(traffic, config.maxTrafficPercent, (value) => onChange({ trafficPercent: value }));
  listen(parking, config.maxParkingMinutes, (value) => onChange({ parkingMinutes: value }));
  return element(
    'div',
    'limits allowances',
    labelled(strings.trafficPercent, traffic),
    labelled(strings.parkingMinutes, parking),
  );
}

/** What price and availability are about. */
function priceChoice(
  { kind, type }: ScoreSettings['price'],
  typesFor: (kind: PriceKind) => readonly DwellingType[],
  onChoice: CriteriaHandlers['onPriceChoice'],
): HTMLElement {
  const kinds = select(strings.priceMeasure, [
    ['sale', strings.toGet.sale],
    ['rent', strings.toGet.rent],
  ]);
  kinds.value = kind;
  kinds.dataset.key = 'price-kind';
  const types = select(
    strings.dwellingType,
    typesFor(kind).map((value) => [value, strings.dwellingTypes[value]]),
  );
  types.value = type;
  types.dataset.key = 'price-type';
  const choose = () => {
    const nextKind = kinds.value === 'rent' ? 'rent' : 'sale';
    const available = typesFor(nextKind);
    const nextType = available.find((value) => value === types.value) ?? available[0];
    if (nextType) onChoice(nextKind, nextType);
  };
  kinds.addEventListener('input', choose);
  types.addEventListener('input', choose);
  return element('div', 'price-choice', kinds, types);
}

function numberInput(value: number, step: number, max?: number): HTMLInputElement {
  const input = element('input');
  input.type = 'number';
  input.min = '0';
  if (max !== undefined) input.max = String(max);
  input.step = String(step);
  input.value = String(value);
  return input;
}
