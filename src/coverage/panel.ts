import { coverage } from '../config';
import { strings } from '../strings';
import { finnishClock, finnishTimeToInstant, formatDate, type DateRange } from '../time';
import { gradientCss, gradientTicks } from './gradient';
import type { CoverageState } from './loader';
import type { CoverageSettings } from './settings';
import { windowStarts } from './typical';

export interface CoveragePanel {
  readonly settings: CoverageSettings;
  /** The chosen date and time, or null while they are missing or out of range. */
  readonly instant: Date | null;
  update(state: CoverageState): void;
}

interface Handlers {
  /** The limit or colouring changed; travel times are the same. */
  onShading(): void;
  /** The date, time or direction changed. */
  onDeparture(): void;
  onRetry(): void;
}

/** Fills `container` with the travel-time limit, departure and request status. */
export function renderCoveragePanel(
  container: HTMLElement,
  dates: DateRange,
  initial: CoverageSettings,
  source: string,
  /** Whether the routing engine may be asked for many departures at once. */
  canSample: boolean,
  handlers: Handlers,
): CoveragePanel {
  const slider = input('range');
  slider.min = String(coverage.minTravelTimeSec / 60);
  slider.max = String(coverage.maxTravelTimeSec / 60);
  slider.step = String(coverage.travelTimeStepSec / 60);
  slider.value = String(initial.maxMinutes);
  const minutes = document.createElement('output');
  const limit = document.createElement('label');
  limit.append(strings.maxTravelTime, ' ', minutes, slider);

  const bands = input('checkbox');
  bands.checked = initial.bands;
  const bandsLabel = document.createElement('label');
  bandsLabel.append(bands, ` ${strings.showBands}`);
  const legend = document.createElement('div');
  legend.className = 'gradient';
  const scale = document.createElement('div');
  scale.className = 'gradient-scale';
  scale.setAttribute('role', 'img');
  scale.style.background = gradientCss();
  scale.style.opacity = String(coverage.opacity);
  const ticks = document.createElement('div');
  ticks.className = 'gradient-ticks';
  legend.append(scale, ticks);

  const transfers = input('checkbox');
  transfers.checked = initial.transfers;
  const transfersLabel = document.createElement('label');
  transfersLabel.append(transfers, ` ${strings.showTransfers}`);
  const transfersNote = document.createElement('p');
  transfersNote.className = 'note';
  transfersNote.textContent = strings.transfersNote;

  const direction = document.createElement('select');
  direction.setAttribute('aria-label', strings.direction);
  direction.append(option('depart', strings.departAt), option('arrive', strings.arriveBy));
  direction.value = initial.arriveBy ? 'arrive' : 'depart';
  const date = input('date', initial.date);
  date.min = dates.min;
  date.max = dates.max;
  const time = input('time', initial.time);
  const departureFields = document.createElement('div');
  departureFields.className = 'departure';
  departureFields.append(labelled(strings.date, date), labelled(strings.time, time));

  const typical = input('checkbox');
  typical.checked = initial.typical && canSample;
  typical.disabled = !canSample;
  const typicalLabel = document.createElement('label');
  typicalLabel.append(typical, ` ${strings.typical}`);
  const typicalNote = document.createElement('p');
  typicalNote.className = 'note';

  const sourceNote = document.createElement('p');
  sourceNote.className = 'note';
  sourceNote.textContent = source;
  const status = document.createElement('p');
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = strings.retry;
  retry.addEventListener('click', handlers.onRetry);

  let state: CoverageState = { status: 'idle' };

  function settings(): CoverageSettings {
    return {
      maxMinutes: Number(slider.value),
      date: date.value,
      time: time.value,
      arriveBy: direction.value === 'arrive',
      typical: typical.checked,
      bands: bands.checked,
      transfers: transfers.checked,
    };
  }

  function instant(): Date | null {
    // Typing can bypass the date field's own limits.
    const isInRange = dates.min <= date.value && date.value <= dates.max;
    return isInRange && time.value ? finnishTimeToInstant(date.value, time.value) : null;
  }

  function showLimit(): void {
    const { maxMinutes } = settings();
    minutes.textContent = strings.minutes(maxMinutes);
    legend.hidden = !bands.checked;
    scale.setAttribute('aria-label', strings.gradientLabel(maxMinutes));
    ticks.replaceChildren(
      ...gradientTicks(maxMinutes).map((tick) => {
        const mark = document.createElement('span');
        mark.textContent = String(tick);
        mark.style.left = `${(tick / maxMinutes) * 100}%`;
        return mark;
      }),
    );
    transfersNote.hidden = !transfers.checked;
  }

  function showWindow(): void {
    const chosen = instant();
    typicalNote.hidden = canSample && !(typical.checked && chosen);
    if (!canSample) {
      typicalNote.textContent = strings.typicalUnavailable;
    } else if (chosen) {
      const { arriveBy } = settings();
      const starts = windowStarts(chosen, arriveBy).sort((a, b) => a.getTime() - b.getTime());
      const [from = chosen] = starts;
      const to = starts.at(-1) ?? chosen;
      typicalNote.textContent = strings.typicalNote(
        finnishClock(from),
        finnishClock(to),
        starts.length,
        arriveBy,
      );
    }
  }

  function showStatus(): void {
    const failed = state.status === 'failed';
    const invalid = instant() === null;
    status.className = failed || invalid ? 'warning' : 'note';
    status.textContent = invalid
      ? strings.invalidDeparture(formatDate(dates.min), formatDate(dates.max))
      : failed
        ? strings.coverageFailed
        : state.status === 'loading'
          ? strings.coverageLoading
          : state.status === 'ready' && state.times.size === 0
            ? strings.nothingReachable
            : '';
    status.hidden = status.textContent === '';
    retry.hidden = invalid || !failed;
  }

  for (const control of [slider, bands, transfers]) {
    control.addEventListener('input', () => {
      showLimit();
      handlers.onShading();
    });
  }
  for (const control of [direction, date, time, typical]) {
    control.addEventListener('input', () => {
      showWindow();
      handlers.onDeparture();
      showStatus();
    });
  }

  container.replaceChildren(
    limit,
    bandsLabel,
    legend,
    transfersLabel,
    transfersNote,
    direction,
    departureFields,
    typicalLabel,
    typicalNote,
    sourceNote,
    status,
    retry,
  );
  showLimit();
  showWindow();
  showStatus();
  return {
    get settings() {
      return settings();
    },
    get instant() {
      return instant();
    },
    update(next) {
      state = next;
      showStatus();
    },
  };
}

function input(type: string, value?: string): HTMLInputElement {
  const element = document.createElement('input');
  element.type = type;
  if (value !== undefined) element.value = value;
  return element;
}

function option(value: string, text: string): HTMLOptionElement {
  const element = document.createElement('option');
  element.value = value;
  element.textContent = text;
  return element;
}

function labelled(text: string, control: HTMLElement): HTMLLabelElement {
  const label = document.createElement('label');
  label.append(text, control);
  return label;
}
