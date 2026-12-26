import { dayParts, longestGapHours, transitStyle } from '../config';
import { loadProcessed } from '../data';
import { strings } from '../strings';
import {
  addDays,
  formatDate,
  isInRange,
  selectableDates,
  weekdayName,
  type DateRange,
} from '../time';
import {
  clock,
  compareWithUsual,
  coveredDates,
  departuresOn,
  describeService,
  nextUsualWeekday,
  twoDigits,
} from './timetable';
import type { Frequency } from './timetable';
import type { LineDepartures, LineProperties, StopProperties, StopTimetable } from './types';

export interface TimetableDialog {
  readonly element: HTMLDialogElement;
  open(stop: StopProperties): void;
}

type Load = (stopId: string) => Promise<StopTimetable>;

const loadTimetable: Load = (stopId) =>
  loadProcessed<StopTimetable>(`transit/timetables/${encodeURIComponent(stopId)}.json`);

/** A stop's departures on one day: how often each line runs, and every departure by hour. */
export function createTimetableDialog(
  lines: ReadonlyMap<string, LineProperties>,
  today: string,
  load: Load = loadTimetable,
): TimetableDialog {
  const dialog = document.createElement('dialog');
  dialog.className = 'timetable';
  const title = document.createElement('h2');
  const close = button('×', strings.closeTimetable, () => dialog.close());
  close.className = 'close';
  const header = document.createElement('header');
  header.append(title, close);

  const date = document.createElement('input');
  date.type = 'date';
  date.setAttribute('aria-label', strings.date);
  const back = button('‹', strings.previousDay, () => step(-1));
  const forward = button('›', strings.nextDay, () => step(1));
  const weekday = document.createElement('strong');
  const dayChoice = document.createElement('div');
  dayChoice.className = 'timetable-day';
  const unusual = document.createElement('span');
  unusual.className = 'warning';
  dayChoice.append(back, date, forward, weekday, unusual);

  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  const content = document.createElement('div');
  content.className = 'timetable-content';
  dialog.append(header, dayChoice, status, content);
  // A click outside the box lands on the dialog itself.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  let stop: StopProperties | null = null;
  let timetable: StopTimetable | null = null;
  let dates: DateRange = { min: today, max: today };
  /** Kept from stop to stop, so that they can be compared. */
  let chosenDate: string | null = null;
  /** Lines the user has switched off at this stop. */
  let hidden = new Set<string>();

  function step(days: number): void {
    if (chosenDate === null) return;
    choose(addDays(chosenDate, days));
  }

  function choose(next: string): void {
    if (isInRange(next, dates)) chosenDate = next;
    render();
  }

  date.addEventListener('input', () => {
    // While a date is being typed it can be missing or out of range.
    if (isInRange(date.value, dates)) choose(date.value);
    else say(strings.invalidTimetableDate(formatDate(dates.min), formatDate(dates.max)), true);
  });

  function say(text: string, isWarning = false): void {
    status.textContent = text;
    status.className = isWarning ? 'warning' : 'note';
  }

  function render(): void {
    if (!timetable || !stop || chosenDate === null) return;
    // Replacing the value while it is being typed would move the cursor.
    if (date.value !== chosenDate) date.value = chosenDate;
    back.disabled = chosenDate <= dates.min;
    forward.disabled = chosenDate >= dates.max;
    const dayName = weekdayName(chosenDate);
    weekday.textContent = dayName;
    const { count, usualCount, isUsual } = compareWithUsual(timetable, chosenDate);
    unusual.textContent = isUsual ? '' : strings.unusualDay(dayName, count, usualCount);
    say([strings.timetableNote, stop.zone === null ? strings.stationNote : ''].join(' ').trim());

    const order = stop.lines;
    const departures = departuresOn(timetable, chosenDate).toSorted(
      (a, b) =>
        order.indexOf(a.line) - order.indexOf(b.line) || a.headsign.localeCompare(b.headsign, 'fi'),
    );
    if (departures.length === 0) {
      content.replaceChildren(paragraph(strings.noDepartures));
      return;
    }
    const shown = departures.filter((departure) => !hidden.has(keyOf(departure)));
    const position = content.scrollTop;
    content.replaceChildren(
      summary(departures, shown),
      shown.length > 0 ? hours(shown) : paragraph(strings.noLineChosen),
    );
    content.scrollTop = position;
  }

  function summary(
    departures: readonly LineDepartures[],
    shown: readonly LineDepartures[],
  ): HTMLElement {
    const table = document.createElement('table');
    table.className = 'timetable-summary';
    const columns = strings.timetableColumns;
    const head = table.createTHead().insertRow();
    head.append(
      headCell(columns.line),
      headCell(columns.to),
      headCell(columns.count),
      headCell(columns.first),
      headCell(columns.last),
      ...dayParts.map(({ id, hours: ranges }) => {
        const [start, end] = [ranges.at(-1)?.[0] ?? 0, ranges[0][1]];
        const cell = headCell(strings.dayParts[id]);
        const small = document.createElement('small');
        small.textContent = strings.hours(start, end);
        cell.append(small);
        return cell;
      }),
      headCell(columns.longestGap(...longestGapHours)),
    );
    const body = table.createTBody();
    for (const departure of departures) {
      const { line, headsign, minutes } = departure;
      const key = keyOf(departure);
      const name = lines.get(line)?.shortName ?? line;
      const toggle = document.createElement('input');
      toggle.type = 'checkbox';
      toggle.checked = !hidden.has(key);
      toggle.dataset.line = key;
      toggle.setAttribute('aria-label', strings.showLine(name, headsign));
      toggle.addEventListener('change', () => {
        if (toggle.checked) hidden.delete(key);
        else hidden.add(key);
        render();
        // The box that was clicked has been replaced.
        content.querySelector<HTMLElement>(`[data-line="${CSS.escape(key)}"]`)?.focus();
      });
      const label = document.createElement('label');
      label.append(toggle, lineBadge(line));
      const row = body.insertRow();
      row.classList.toggle('is-off', hidden.has(key));
      row.insertCell().append(label);
      row.insertCell().textContent = headsign;
      addService(row, minutes);
    }
    if (departures.length > 1) {
      const row = table.createTFoot().insertRow();
      const cell = row.insertCell();
      cell.colSpan = 2;
      cell.textContent = strings.chosenTogether;
      addService(
        row,
        shown.flatMap(({ minutes }) => minutes).sort((a, b) => a - b),
      );
    }
    return table;
  }

  function hours(shown: readonly LineDepartures[]): HTMLElement {
    const byHour = Array.from({ length: 24 }, () => [] as { minute: number; of: LineDepartures }[]);
    for (const of of shown) {
      for (const minute of of.minutes) byHour[Math.floor(minute / 60)]?.push({ minute, of });
    }
    const table = document.createElement('table');
    table.className = 'timetable-hours';
    table
      .createTHead()
      .insertRow()
      .append(headCell(strings.hour), headCell(strings.perHour), headCell(strings.departureTimes));
    const body = table.createTBody();
    for (const [hour, departures] of byHour.entries()) {
      const row = body.insertRow();
      const name = document.createElement('th');
      name.scope = 'row';
      name.textContent = twoDigits(hour);
      row.append(name);
      row.insertCell().textContent = departures.length > 0 ? String(departures.length) : '–';
      departures.sort((a, b) => a.minute - b.minute);
      row.insertCell().append(
        ...departures.map(({ minute, of }) => {
          const time = document.createElement('span');
          time.className = 'timetable-time';
          const badge = lineBadge(of.line);
          time.title = strings.departureTitle(clock(minute), badge.textContent, of.headsign);
          time.append(twoDigits(minute % 60), badge);
          return time;
        }),
      );
    }
    return table;
  }

  function lineBadge(routeId: string): HTMLElement {
    const line = lines.get(routeId);
    const badge = document.createElement('span');
    badge.className = 'line-badge';
    badge.style.background = transitStyle.modeColors[line?.mode ?? 'bus'];
    badge.textContent = line?.shortName ?? routeId;
    return badge;
  }

  return {
    element: dialog,
    open(next) {
      stop = next;
      timetable = null;
      hidden = new Set();
      title.textContent = strings.timetableOf(next.name, next.code);
      dialog.setAttribute('aria-label', `${strings.timetable}: ${title.textContent}`);
      dayChoice.hidden = true;
      content.replaceChildren();
      say(strings.timetableLoading);
      if (!dialog.open) dialog.showModal();
      load(next.stopId).then(
        (loaded) => {
          // Another stop may have been opened meanwhile.
          if (stop !== next) return;
          timetable = loaded;
          const covered = coveredDates(loaded);
          dates = selectableDates({ validFrom: covered.min, validTo: covered.max }, today);
          if (chosenDate === null || !isInRange(chosenDate, dates)) {
            chosenDate = nextUsualWeekday(loaded, dates, today);
          }
          date.min = dates.min;
          date.max = dates.max;
          dayChoice.hidden = false;
          render();
        },
        (error: unknown) => {
          console.error(error);
          if (stop === next) say(strings.timetableFailed, true);
        },
      );
    },
  };
}

function keyOf({ line, headsign }: LineDepartures): string {
  return `${line} ${headsign}`;
}

/** The cells after the line and its destination. */
function addService(row: HTMLTableRowElement, minutes: readonly number[]): void {
  const service = describeService(minutes);
  const texts = service
    ? [
        String(service.count),
        clock(service.first),
        clock(service.last),
        ...service.frequencies.map(frequencyText),
        strings.gap(service.longestGap),
      ]
    : ['0', ...Array<string>(dayParts.length + 3).fill(strings.noValue)];
  for (const text of texts) row.insertCell().textContent = text;
}

function frequencyText(frequency: Frequency): string {
  if (frequency.kind === 'none') return strings.noValue;
  return frequency.kind === 'count'
    ? strings.timesADay(frequency.count)
    : strings.minutes(frequency.minutes);
}

function headCell(text: string): HTMLTableCellElement {
  const cell = document.createElement('th');
  cell.scope = 'col';
  cell.textContent = text;
  return cell;
}

function paragraph(text: string): HTMLElement {
  const element = document.createElement('p');
  element.textContent = text;
  return element;
}

function button(text: string, label: string, onClick: () => void): HTMLButtonElement {
  const element = document.createElement('button');
  element.type = 'button';
  element.textContent = text;
  element.title = label;
  element.setAttribute('aria-label', label);
  element.addEventListener('click', onClick);
  return element;
}
