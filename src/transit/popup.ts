import { transitStyle } from '../config';
import { strings } from '../strings';
import type { LineProperties, StopProperties } from './types';

type SelectLine = (routeId: string) => void;

export function stopPopup(
  stop: Pick<StopProperties, 'name' | 'code' | 'zone'>,
  lines: readonly LineProperties[],
  onSelect: SelectLine,
  onStartHere: () => void,
): HTMLElement {
  const details = document.createElement('p');
  details.textContent =
    stop.zone === null ? strings.trainStation : strings.stopDetails(stop.code, stop.zone);
  const start = document.createElement('button');
  start.type = 'button';
  start.className = 'start-here';
  start.textContent = strings.startHere;
  start.addEventListener('click', onStartHere);
  return popup(stop.name, details, lineButtons(lines, onSelect), start);
}

/** Lets the user choose when several lines share the clicked street. */
export function lineChoicePopup(
  lines: readonly LineProperties[],
  onSelect: SelectLine,
): HTMLElement {
  return popup(strings.linesHere, lineButtons(lines, onSelect));
}

function popup(title: string, ...content: HTMLElement[]): HTMLElement {
  const root = document.createElement('div');
  root.className = 'map-popup';
  const heading = document.createElement('h3');
  heading.textContent = title;
  root.append(heading, ...content);
  return root;
}

function lineButtons(lines: readonly LineProperties[], onSelect: SelectLine): HTMLElement {
  if (lines.length === 0) {
    const none = document.createElement('p');
    none.textContent = strings.noLinesAtStop;
    return none;
  }
  const list = document.createElement('div');
  list.className = 'line-buttons';
  for (const line of lines) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = line.shortName;
    button.title = line.longName;
    button.style.background = transitStyle.modeColors[line.mode];
    button.addEventListener('click', () => onSelect(line.routeId));
    list.append(button);
  }
  return list;
}
