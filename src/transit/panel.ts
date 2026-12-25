import { transitStyle } from '../config';
import { strings } from '../strings';
import { formatDate } from '../time';
import type { LineProperties, TransitMeta, TransitMode } from './types';
import { parseLineNumbers, type TransitView } from './view';

export interface TransitPanel {
  /** Shows the selected line, and which typed line numbers do not exist. */
  update(view: TransitView): void;
  /** Resets the filter controls and reports the change. */
  clearFilters(): void;
}

/** Fills `container` with the line filters, the selected line and feed validity. */
export function renderTransitPanel(
  container: HTMLElement,
  lines: ReadonlyMap<string, LineProperties>,
  meta: TransitMeta,
  today: string,
  onChange: (change: Partial<TransitView>) => void,
): TransitPanel {
  const title = document.createElement('h2');
  title.textContent = strings.transitTitle;

  const all = [...lines.values()];
  const hiddenModes = new Set<TransitMode>();
  const toggles: HTMLInputElement[] = [];
  const modes = document.createElement('div');
  modes.className = 'modes';
  for (const mode of ['tram', 'bus', 'train'] as const) {
    if (!all.some((line) => line.mode === mode)) continue;
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.checked = true;
    toggles.push(toggle);
    toggle.addEventListener('change', () => {
      if (toggle.checked) hiddenModes.delete(mode);
      else hiddenModes.add(mode);
      onChange({ hiddenModes: new Set(hiddenModes) });
    });
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = transitStyle.modeColors[mode];
    const label = document.createElement('label');
    label.append(toggle, swatch, strings.modes[mode]);
    modes.append(label);
  }

  const numbers = document.createElement('input');
  numbers.type = 'text';
  numbers.placeholder = strings.lineNumbersPlaceholder;
  numbers.addEventListener('input', () => {
    onChange({ lineNumbers: parseLineNumbers(numbers.value) });
  });
  const numbersLabel = document.createElement('label');
  numbersLabel.append(strings.lineNumbersLabel, numbers);
  const unknown = document.createElement('p');
  unknown.className = 'warning';
  unknown.hidden = true;

  const selected = document.createElement('div');
  selected.className = 'selected-line';
  selected.hidden = true;
  const selectedName = document.createElement('p');
  const clear = document.createElement('button');
  clear.type = 'button';
  clear.textContent = strings.clearSelection;
  clear.addEventListener('click', () => onChange({ selectedLine: null }));
  selected.append(selectedName, clear);

  const validity = document.createElement('p');
  const isCurrent = meta.validFrom <= today && today <= meta.validTo;
  validity.className = isCurrent ? 'note' : 'warning';
  validity.textContent = strings.feedValidity(formatDate(meta.validFrom), formatDate(meta.validTo));
  if (!isCurrent) validity.append(` ${strings.feedNotCurrent}`);

  container.replaceChildren(title, modes, numbersLabel, unknown, selected, validity);

  const known = new Set(all.map((line) => line.shortName.toLowerCase()));
  return {
    update(view) {
      const missing = [...view.lineNumbers].filter((number) => !known.has(number));
      unknown.hidden = missing.length === 0;
      unknown.textContent = strings.unknownLines(missing.join(', ').toUpperCase());

      const line = view.selectedLine === null ? undefined : lines.get(view.selectedLine);
      selected.hidden = !line;
      selectedName.textContent = line ? strings.selectedLine(line.shortName, line.longName) : '';
    },
    clearFilters() {
      hiddenModes.clear();
      for (const toggle of toggles) toggle.checked = true;
      numbers.value = '';
      onChange({ hiddenModes: new Set(), lineNumbers: new Set() });
    },
  };
}
