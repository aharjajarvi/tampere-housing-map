import { button, checkbox, element, note, title } from '../../dom';
import { strings } from '../../strings';
import type { DestinationSearch } from './search';

/** One of the best areas. */
export interface AreaRow {
  readonly cell: string;
  readonly name: string;
  readonly facts: string;
  readonly score: number;
  readonly color: string | undefined;
}

export interface AreasView {
  readonly rows: readonly AreaRow[];
  readonly isOnlyTampere: boolean;
  /** Stands in for the list when there is none. */
  readonly message: string | null;
  /** Goes with the list. */
  readonly hint: string | null;
}

/** One of the things that count, in a few words. */
export interface SummaryPart {
  /** Of its card under "What matters". */
  readonly id: string;
  readonly text: string;
}

/** Of which one is shown at a time. */
const tabs = ['homes', 'areas'] as const;
export type ResultTab = (typeof tabs)[number];

interface Handlers {
  onClose(): void;
  /** Opens "What matters", at the card of `id` if given. */
  onEdit(id?: string): void;
  onArea(cell: string): void;
  onOnlyTampere(isOnly: boolean): void;
  onWithoutDestination(): void;
}

/** Homes and areas, best first, under a summary of what counts. */
export function createResults(
  handlers: Handlers,
  parts: {
    /** Filled by whoever adds homes. */
    readonly homes: HTMLElement;
    /** Chooses among saved settings. */
    readonly profiles: HTMLElement;
    readonly warning: HTMLElement;
    readonly search: DestinationSearch;
  },
) {
  const { homes, profiles, warning, search } = parts;
  const heading = title('h2', strings.scoreTitle);
  const back = button(strings.backTo(strings.map), handlers.onClose, 'back');
  const chips = element('div', 'chips');
  const areaList = element('ol', 'results');
  const message = note('');
  const tampere = checkbox(true, strings.onlyTampere);
  tampere.input.addEventListener('input', () => handlers.onOnlyTampere(tampere.input.checked));
  const areas = element('section', '', tampere.label, message, areaList);

  const content: Readonly<Record<ResultTab, HTMLElement>> = { homes, areas };
  const tabList = element('div', 'tabs');
  tabList.setAttribute('role', 'tablist');
  let tab: ResultTab = 'areas';
  let homeCount = 0;
  let isAsking = false;
  const tabButtons = tabs.map((id, index) => {
    const created = button('', () => {
      showTab(id);
      scroll.scrollTop = 0;
    });
    created.id = `score-tab-${id}`;
    created.setAttribute('role', 'tab');
    created.setAttribute('aria-controls', `score-part-${id}`);
    content[id].id = `score-part-${id}`;
    content[id].setAttribute('role', 'tabpanel');
    content[id].setAttribute('aria-labelledby', created.id);
    created.addEventListener('keydown', ({ key }) => {
      const step = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
      const next = (index + step + tabs.length) % tabs.length;
      const [tabThere, buttonThere] = [tabs[next], tabButtons[next]];
      if (step === 0 || !tabThere) return;
      showTab(tabThere);
      buttonThere?.focus();
    });
    return created;
  });
  tabList.append(...tabButtons);

  const question = element(
    'section',
    'hero',
    element('h3', '', strings.firstQuestion),
    element('p', '', strings.firstQuestionNote),
    search.element,
    button(strings.goWithout, handlers.onWithoutDestination, 'link'),
  );
  const scroll = element('div', 'score-body', question, homes, areas);
  const top = element('header', '', back, heading, profiles);
  const own = element('div', 'score-view', top, warning, chips, tabList, scroll);

  function show(): void {
    for (const [index, id] of tabs.entries()) {
      const isOpen = id === tab;
      // Saved homes show below the question, which only takes the place of the areas.
      content[id].hidden = isAsking ? id === 'areas' || homeCount === 0 : !isOpen;
      const own = tabButtons[index];
      if (!own) continue;
      own.textContent = id === 'homes' ? strings.homesTab(homeCount) : strings.areasTab;
      own.setAttribute('aria-selected', String(isOpen));
      own.tabIndex = isOpen ? 0 : -1;
    }
    question.hidden = !isAsking;
    tabList.hidden = chips.hidden = isAsking;
  }
  function showTab(next: ResultTab): void {
    tab = next;
    show();
  }
  show();

  return {
    element: own,
    heading,
    scroll,
    showTab,
    showHomeCount(count: number) {
      homeCount = count;
      show();
    },
    showQuestion(isAsked: boolean) {
      isAsking = isAsked;
      show();
    },
    showSummary(summary: readonly SummaryPart[]) {
      chips.replaceChildren(
        ...summary.map(({ id, text }) => button(text, () => handlers.onEdit(id), 'chip')),
        button(strings.editCriteria, () => handlers.onEdit(), 'link'),
      );
    },
    showAreas({ rows, isOnlyTampere, message: text, hint }: AreasView) {
      tampere.input.checked = isOnlyTampere;
      message.textContent = text ?? (rows.length === 0 ? strings.allLeftOut : (hint ?? ''));
      message.hidden = message.textContent === '';
      areaList.replaceChildren(
        ...(text === null ? rows : []).map((row, index) => {
          const swatch = element('span', 'legend-swatch');
          swatch.hidden = row.color === undefined;
          if (row.color !== undefined) swatch.style.background = row.color;
          const go = button('', () => handlers.onArea(row.cell));
          go.dataset.key = row.cell;
          go.append(
            element('span', 'rank', String(index + 1)),
            element('span', 'home', row.name, element('span', 'facts', row.facts)),
            element('span', 'result', swatch, element('strong', '', String(Math.round(row.score)))),
          );
          return element('li', '', go);
        }),
      );
      areaList.hidden = areaList.children.length === 0;
    },
    /** Puts the focus on a home or area. False when it is not there. */
    focusOn(key: string): boolean {
      const found = scroll.querySelector<HTMLElement>(`[data-key="${CSS.escape(key)}"]`);
      if (!found || found.closest('[hidden]')) return false;
      found.focus({ preventScroll: true });
      found.scrollIntoView({ block: 'nearest' });
      return true;
    },
  };
}
