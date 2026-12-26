import type { PriceKind } from '../score/settings';
import { strings } from '../strings';
import type { Rating } from './types';
import { createFilterControls, type FilterView, type HomeFilter } from './filters';

/** A home in the ranked list. */
export interface HomeRow {
  readonly id: string;
  /** Null for homes without a score. */
  readonly rank: number | null;
  /** How the rank changes with the weights; null when it does not. */
  readonly range: string | null;
  readonly address: string;
  readonly facts: string;
  /** The score, or why there is none. */
  readonly result: string;
  readonly rating: Rating | null;
  /** Stands out, because something is missing or not exact. */
  readonly remark: string | null;
}

export interface HomesView {
  /** Those that pass the filter. */
  readonly rows: readonly HomeRow[];
  /** Whether there are any homes, shown or not. */
  readonly hasHomes: boolean;
  readonly filter: FilterView;
  readonly selected: string | null;
  /** What is going on, or went wrong. */
  readonly messages: readonly string[];
  /** Offers to switch the scores to this, as some homes are not scored now. */
  readonly needsKind: PriceKind | null;
  /** Homes that wait to be looked up again. */
  readonly canRetry: boolean;
  /** Address of the home that is being set on the map. */
  readonly picking: string | null;
}

interface Handlers {
  /** Opens the form for a new home. */
  onAdd(): void;
  onImport(text: string, html: string): void;
  onImportFile(file: File): void;
  onExport(): void;
  onSelect(id: string): void;
  /** The pointer or focus is on a home in the list, or has left it. */
  onPoint(id: string | null): void;
  onTable(): void;
  onFilter(filter: HomeFilter): void;
  onRemoveAll(): void;
  onKind(kind: PriceKind): void;
  onRetry(): void;
  onCancelPicking(): void;
}

export interface HomesPanel {
  show(view: HomesView): void;
  foldImport(isFolded: boolean): void;
  /** What an import came to. */
  showImported(message: string, isDone: boolean): void;
  scrollTo(id: string): void;
}

/** Fills `container` with the import box and the ranked homes. */
export function createHomesPanel(
  container: HTMLElement,
  /** Chooses among saved lists. */
  lists: HTMLElement,
  handlers: Handlers,
): HomesPanel {
  const title = document.createElement('h3');
  title.textContent = strings.homes;

  const box = document.createElement('details');
  box.className = 'import';
  // Nothing else to do here at first.
  box.open = true;
  const summary = document.createElement('summary');
  summary.textContent = strings.importHomes;
  const input = document.createElement('textarea');
  input.rows = 5;
  input.setAttribute('aria-label', strings.importLabel);
  // The text box keeps only plain text, but links to the ads are in the rest.
  let html = '';
  input.addEventListener('paste', (event) => {
    html += event.clipboardData?.getData('text/html') ?? '';
  });
  input.addEventListener('input', () => {
    if (input.value.trim() === '') html = '';
  });
  const imported = paragraph('', 'note');
  imported.setAttribute('role', 'status');
  const file = document.createElement('input');
  file.type = 'file';
  file.accept = '.csv,text/csv';
  file.hidden = true;
  file.addEventListener('change', () => {
    const [chosen] = file.files ?? [];
    if (chosen) handlers.onImportFile(chosen);
    // So that the same file can be chosen again.
    file.value = '';
  });
  const importFile = button(strings.importCsv, () => file.click());
  importFile.title = strings.csvHint;
  const exportFile = button(strings.exportCsv, handlers.onExport);
  exportFile.title = strings.exportCsvHint;
  const files = document.createElement('div');
  files.className = 'home-files';
  files.append(button(strings.addHome, handlers.onAdd), importFile, exportFile, file);
  box.append(
    summary,
    paragraph(strings.importHint, 'note'),
    input,
    button(strings.importButton, () => handlers.onImport(input.value, html)),
  );

  const messages = document.createElement('div');
  messages.className = 'score-list';
  const list = document.createElement('ol');
  list.className = 'homes';
  const foot = document.createElement('div');
  foot.className = 'score-list';
  const table = button(strings.openTable, handlers.onTable);
  const filterChoice = createFilterControls(handlers.onFilter);
  container.replaceChildren(
    title,
    lists,
    box,
    files,
    imported,
    messages,
    table,
    filterChoice.element,
    list,
    foot,
  );

  return {
    show({ rows, hasHomes, filter, selected, messages: texts, needsKind, canRetry, picking }) {
      messages.replaceChildren(
        ...texts.map((text) => paragraph(text, 'note')),
        ...(needsKind === null
          ? []
          : [
              paragraph(strings.homesNeedKind[needsKind], 'warning'),
              button(strings.scoreForKind[needsKind], () => handlers.onKind(needsKind)),
            ]),
        ...(canRetry ? [button(strings.retry, handlers.onRetry)] : []),
        ...(picking === null
          ? []
          : [
              paragraph(strings.clickHome(picking), 'warning'),
              button(strings.cancel, handlers.onCancelPicking),
            ]),
      );
      list.replaceChildren(...rows.map((row) => rowItem(row, row.id === selected, handlers)));
      list.hidden = rows.length === 0;
      table.hidden = !hasHomes;
      exportFile.hidden = !hasHomes;
      filterChoice.element.hidden = !hasHomes;
      filterChoice.show(filter);
      foot.replaceChildren(
        ...(!hasHomes
          ? []
          : [
              paragraph(strings.homesNote, 'note'),
              ...(rows.some(({ range }) => range !== null)
                ? [paragraph(strings.rankRangeNote, 'note')]
                : []),
              button(strings.removeAllHomes, handlers.onRemoveAll),
            ]),
      );
    },
    showImported(message, isDone) {
      imported.textContent = message;
      if (!isDone) return;
      box.open = false;
      input.value = '';
      html = '';
    },
    foldImport(isFolded) {
      box.open = !isFolded;
      imported.textContent = '';
    },
    scrollTo(id) {
      const item = [...list.children].find(
        (child) => child instanceof HTMLElement && child.dataset.id === id,
      );
      item?.scrollIntoView({ block: 'nearest' });
    },
  };
}

function rowItem(row: HomeRow, isSelected: boolean, handlers: Handlers): HTMLElement {
  const go = button('', () => handlers.onSelect(row.id));
  go.classList.toggle('is-out', row.rating === 'no');
  if (isSelected) go.setAttribute('aria-current', 'true');
  const rank = span(row.rank === null ? '–' : String(row.rank), 'rank');
  if (row.range !== null) rank.append(span(row.range, 'range'));
  const text = span('', 'home');
  text.append(span(row.address), span(row.facts, 'facts'));
  if (row.rating !== null)
    text.append(span(strings.rated[row.rating], `rated rated-${row.rating}`));
  if (row.remark !== null) text.append(span(row.remark, 'warning'));
  const result = document.createElement('strong');
  result.textContent = row.result;
  go.append(rank, text, result);
  go.addEventListener('mouseenter', () => handlers.onPoint(row.id));
  go.addEventListener('mouseleave', () => handlers.onPoint(null));
  go.addEventListener('focus', () => handlers.onPoint(row.id));
  go.addEventListener('blur', () => handlers.onPoint(null));
  const item = document.createElement('li');
  item.dataset.id = row.id;
  item.append(go);
  return item;
}

function paragraph(text: string, className: string): HTMLElement {
  const created = document.createElement('p');
  created.className = className;
  created.textContent = text;
  return created;
}

function span(text: string, className = ''): HTMLElement {
  const created = document.createElement('span');
  created.className = className;
  created.textContent = text;
  return created;
}

export function button(text: string, onClick: () => void): HTMLButtonElement {
  const created = document.createElement('button');
  created.type = 'button';
  created.textContent = text;
  created.addEventListener('click', onClick);
  return created;
}

export function option(value: string, text: string): HTMLOptionElement {
  const created = document.createElement('option');
  created.value = value;
  created.textContent = text;
  return created;
}
