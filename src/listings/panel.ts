import { button, element, note } from '../dom';
import type { PriceKind } from '../score/settings';
import { strings } from '../strings';
import { countFilters, createFilterControls, type FilterView, type HomeFilter } from './filters';
import type { Rating } from './types';

/** A home in the ranked list. */
export interface HomeRow {
  readonly id: string;
  /** Null for homes without a score. */
  readonly rank: number | null;
  readonly address: string;
  readonly facts: string;
  /** The score, or why there is none. */
  readonly result: string;
  /** Of the score, as on the map. */
  readonly color: string | undefined;
  readonly rating: Rating | null;
  /** Stands out, because something is missing or not exact. */
  readonly remark: string | null;
}

export interface HomesView {
  /** Those that pass the filter. */
  readonly rows: readonly HomeRow[];
  /** Whether there are any homes, shown or not. */
  readonly hasHomes: boolean;
  /** Whether there is more than one list to choose from. */
  readonly hasLists: boolean;
  readonly filter: FilterView;
  readonly selected: string | null;
  /** What is going on, or went wrong. */
  readonly messages: readonly string[];
  /** Offers to switch the scores to this, as some homes are not scored now. */
  readonly needsKind: PriceKind | null;
  /** Homes that wait to be looked up again. */
  readonly canRetry: boolean;
}

interface Handlers {
  /** Asks how to add homes. */
  onAdd(): void;
  onSelect(id: string): void;
  /** The pointer or focus is on a home in the list, or has left it. */
  onPoint(id: string | null): void;
  onTable(): void;
  onFilter(filter: HomeFilter): void;
  onKind(kind: PriceKind): void;
  onRetry(): void;
}

export interface HomesPanel {
  show(view: HomesView): void;
}

/** Fills `container` with the ranked homes. */
export function createHomesPanel(
  container: HTMLElement,
  /** Chooses among saved lists. */
  lists: HTMLElement,
  handlers: Handlers,
): HomesPanel {
  const filterChoice = createFilterControls(handlers.onFilter);
  filterChoice.element.id = 'home-filter';
  filterChoice.element.hidden = true;
  const filterButton = button(
    '',
    () => {
      filterChoice.element.hidden = !filterChoice.element.hidden;
      filterButton.setAttribute('aria-expanded', String(!filterChoice.element.hidden));
    },
    'link',
  );
  filterButton.setAttribute('aria-expanded', 'false');
  filterButton.setAttribute('aria-controls', filterChoice.element.id);
  const messages = element('div', 'score-list');
  const list = element('ol', 'results');
  const none = note(strings.noneFits);
  const empty = element(
    'div',
    'hero',
    element('h3', '', strings.noHomes),
    element('p', '', strings.noHomesHint),
  );
  const add = button(strings.addHomes, handlers.onAdd);
  const table = button(strings.openTable, handlers.onTable);
  const top = element('div', 'list-top', add, table, lists, filterButton);
  const foot = note(strings.homesNote);
  container.replaceChildren(empty, top, filterChoice.element, messages, list, none, foot);

  return {
    show({ rows, hasHomes, hasLists, filter, selected, messages: texts, needsKind, canRetry }) {
      lists.hidden = !hasLists;
      messages.replaceChildren(
        ...texts.map(note),
        ...(needsKind === null
          ? []
          : [
              element('p', 'warning', strings.homesNeedKind[needsKind]),
              button(strings.scoreForKind[needsKind], () => handlers.onKind(needsKind)),
            ]),
        ...(canRetry ? [button(strings.retry, handlers.onRetry)] : []),
      );
      list.replaceChildren(...rows.map((row) => rowItem(row, row.id === selected, handlers)));
      list.hidden = rows.length === 0;
      none.hidden = !hasHomes || rows.length > 0;
      empty.hidden = hasHomes;
      foot.hidden = !hasHomes;
      add.classList.toggle('main', !hasHomes);
      // An empty table is a place to type homes in, and is opened from "Add homes".
      table.hidden = !hasHomes;
      filterButton.hidden = !hasHomes;
      filterButton.textContent = strings.filterButton(countFilters(filter.filter));
      if (!hasHomes) filterChoice.element.hidden = true;
      filterChoice.show(filter);
    },
  };
}

function rowItem(row: HomeRow, isSelected: boolean, handlers: Handlers): HTMLElement {
  const swatch = element('span', 'legend-swatch');
  swatch.hidden = row.color === undefined;
  if (row.color !== undefined) swatch.style.background = row.color;
  const text = element(
    'span',
    'home',
    element('span', '', row.address),
    element('span', 'facts', row.facts),
  );
  if (row.rating !== null)
    text.append(element('span', `rated rated-${row.rating}`, strings.rated[row.rating]));
  if (row.remark !== null) text.append(element('span', 'warning', row.remark));
  const go = button('', () => handlers.onSelect(row.id));
  go.dataset.key = row.id;
  go.classList.toggle('is-out', row.rating === 'no');
  if (isSelected) go.setAttribute('aria-current', 'true');
  go.append(
    element('span', 'rank', row.rank === null ? strings.noValue : String(row.rank)),
    text,
    element('span', 'result', swatch, element('strong', '', row.result)),
  );
  go.addEventListener('mouseenter', () => handlers.onPoint(row.id));
  go.addEventListener('mouseleave', () => handlers.onPoint(null));
  go.addEventListener('focus', () => handlers.onPoint(row.id));
  go.addEventListener('blur', () => handlers.onPoint(null));
  return element('li', '', go);
}
