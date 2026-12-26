import { button, dialog, element, iconButton, note } from '../dom';
import { locale } from '../language';
import { strings } from '../strings';
import { finnishDate, formatDate } from '../time';
import { emptyAd } from './csvFile';
import { applyChange, createField, type Change, type FieldId } from './fields';
import { createFilterControls, type FilterView, type HomeFilter } from './filters';
import { describeRank, isRightOfOccupancy, pricePerM2, type RankedHome } from './rank';
import type { ReachOf } from './reach';
import { ratings, type Listing } from './types';

/** What the table is for now: correcting facts, or comparing what follows from them. */
type ColumnSet = 'facts' | 'distances';

/** One column: what it shows, and what it is sorted by. */
interface Column {
  readonly id: string;
  readonly title: string;
  /** Explains the title. */
  readonly hint?: string;
  /** Sorting starts from the largest. */
  readonly isLargestFirst?: boolean;
  readonly isText?: boolean;
  /** Shows it in both sets when left out. */
  readonly set?: ColumnSet;
  /** The fact that can be edited in it. */
  readonly field?: FieldId;
  text(home: RankedHome): string;
  /** Null goes last, whichever way it is sorted. */
  value(home: RankedHome): number | string | null;
}

const number = (value: number | null, digits = 0) =>
  value === null
    ? strings.noValue
    : value.toLocaleString(locale, {
        minimumFractionDigits: digits,
        maximumFractionDigits: Math.max(digits, 1),
      });

/** How much dearer than the area a home is, as a share; null when either is not known. */
export function aboveArea({ listing, home }: RankedHome): number | null {
  const own = pricePerM2(listing);
  return own === null || !home?.areaPrice ? null : own / home.areaPrice - 1;
}

/** The home's own columns, and then one for each criterion in use, except the price. */
export function columnsFor(homes: readonly RankedHome[], reachOf: ReachOf | null = null): Column[] {
  const criteria = homes.find(({ home }) => home)?.home?.criteria ?? [];
  const score = ({ home }: RankedHome) =>
    home?.scored.result.status === 'scored' ? home.scored.result.score : null;
  return [
    {
      id: 'address',
      field: 'address',
      title: strings.columns.address,
      isText: true,
      text: ({ listing }) => listing.address,
      value: ({ listing }) => listing.address,
    },
    {
      id: 'score',
      title: strings.columns.score,
      isLargestFirst: true,
      text(home) {
        const own = score(home);
        if (own !== null) return String(Math.round(own));
        return home.home?.scored.result.status === 'ruled-out'
          ? strings.scoreRuledOut
          : strings.noValue;
      },
      value: score,
    },
    {
      id: 'rating',
      field: 'rating',
      title: strings.columns.rating,
      text: ({ listing: { rating } }) =>
        rating === null ? strings.noValue : strings.ratings[rating],
      // "Yes" first.
      value: ({ listing: { rating } }) => (rating === null ? null : ratings.indexOf(rating)),
    },
    {
      id: 'price',
      field: 'price',
      set: 'facts',
      title: strings.columns.price,
      text: ({ listing }) =>
        listing.priceEur === null
          ? strings.noValue
          : number(listing.priceEur, Number.isInteger(listing.priceEur) ? 0 : 2),
      value: ({ listing }) => listing.priceEur,
    },
    {
      id: 'area',
      field: 'area',
      set: 'facts',
      title: strings.columns.area,
      isLargestFirst: true,
      text: ({ listing }) => number(listing.areaM2),
      value: ({ listing }) => listing.areaM2,
    },
    {
      id: 'perM2',
      set: 'facts',
      title: strings.columns.perM2,
      text({ listing }) {
        if (isRightOfOccupancy(listing)) return strings.occupancy;
        const perM2 = pricePerM2(listing);
        return listing.kind === 'sale' ? number(perM2 && Math.round(perM2)) : number(perM2, 2);
      },
      value: ({ listing }) => pricePerM2(listing),
    },
    {
      id: 'rooms',
      field: 'rooms',
      set: 'facts',
      title: strings.columns.rooms,
      isLargestFirst: true,
      text: ({ listing }) => number(listing.rooms),
      value: ({ listing }) => listing.rooms,
    },
    {
      id: 'floor',
      field: 'floor',
      set: 'facts',
      title: strings.columns.floor,
      isLargestFirst: true,
      text: ({ listing }) => listing.floor ?? strings.noValue,
      value: ({ listing }) => (listing.floor === null ? null : parseInt(listing.floor, 10)),
    },
    {
      id: 'year',
      field: 'year',
      set: 'facts',
      title: strings.columns.year,
      isLargestFirst: true,
      text: ({ listing }) => listing.buildYear?.toString() ?? strings.noValue,
      value: ({ listing }) => listing.buildYear,
    },
    {
      id: 'free',
      field: 'free',
      set: 'facts',
      title: strings.columns.free,
      text: ({ listing: { available } }) =>
        available === null
          ? strings.noValue
          : available === 'now'
            ? strings.now
            : formatDate(available),
      // "now" comes before any date.
      value: ({ listing: { available } }) => (available === 'now' ? '' : available),
    },
    {
      id: 'note',
      field: 'note',
      set: 'facts',
      title: strings.columns.note,
      isText: true,
      text: ({ listing: { note } }) => note.trim(),
      value: ({ listing: { note } }) => note.trim() || null,
    },
    {
      id: 'rank',
      set: 'distances',
      title: strings.columns.rank,
      hint: strings.rankRangeNote,
      text: (home) => describeRank(home) ?? strings.noValue,
      value: ({ rank }) => rank,
    },
    {
      id: 'aboveArea',
      set: 'distances',
      title: strings.columns.aboveArea,
      hint: strings.aboveAreaHint,
      text(home) {
        const share = aboveArea(home);
        return share === null ? strings.noValue : strings.signedPercent(share);
      },
      value: aboveArea,
    },
    ...(reachOf === null
      ? []
      : [
          {
            id: 'reach',
            set: 'distances' as const,
            title: strings.columns.reach,
            hint: strings.reachHint,
            text: ({ listing }: RankedHome) => reachOf(listing)?.text ?? strings.noValue,
            value: ({ listing }: RankedHome) => reachOf(listing)?.seconds ?? null,
          },
        ]),
    ...criteria
      .filter(({ id, settings }) => id !== 'price' && settings.enabled)
      .map(({ id, brief }): Column => {
        const value = ({ home }: RankedHome) =>
          home?.scored.result.parts.find((part) => part.id === id)?.value ?? null;
        return {
          id: `criterion-${id}`,
          set: 'distances',
          title: brief,
          text: (home) =>
            home.home
              ? (home.home.criteria
                  .find((criterion) => criterion.id === id)
                  ?.summarize(value(home), home.home.scored.place) ?? strings.noValue)
              : strings.noValue,
          value,
        };
      }),
  ];
}

const isIn = (column: Column, set: ColumnSet) => (column.set ?? set) === set;

export function sortHomes(
  homes: readonly RankedHome[],
  { value }: Pick<Column, 'value'>,
  isDescending: boolean,
): RankedHome[] {
  return homes.toSorted((a, b) => {
    const [first, second] = [value(a), value(b)];
    if (first === null || second === null) return Number(first === null) - Number(second === null);
    const order =
      typeof first === 'number' && typeof second === 'number'
        ? // Infinite travel times are equal, not unordered.
          first === second
          ? 0
          : first - second
        : String(first).localeCompare(String(second), 'fi', { numeric: true });
    return isDescending ? -order : order;
  });
}

interface Handlers {
  /** The user wants to see a home on the map. */
  onSelect(id: string): void;
  onChange(id: string, change: Change): void;
  /**
   * Saves a new home, which has an address now. Returns the home on the list that it would
   * repeat, in which case nothing was saved.
   */
  onAdd(home: Listing): Listing | null;
  onRemove(id: string): void;
  onRemoveAll(): void;
  onPaste(): void;
  onExport(): void;
  onFilter(filter: HomeFilter): void;
  onOpen(): void;
  onClose(): void;
}

export interface TableView {
  /** All of them, best first. */
  readonly homes: readonly RankedHome[];
  /** Those that pass the filter. */
  readonly shown: ReadonlySet<string>;
  readonly filter: FilterView;
  readonly selected: string | null;
  /** Of new homes. */
  readonly kind: Listing['kind'];
  /** Travel times from the chosen place; null when there are none. */
  readonly reachOf: ReachOf | null;
  colorOf(home: RankedHome): string | undefined;
  /** What is missing or not exact. */
  remarkOf(home: RankedHome): string | null;
}

export interface HomesTable {
  readonly element: HTMLDialogElement;
  /** Where messages go while the table is open. */
  readonly messages: HTMLElement;
  open(): void;
  /** Adds an empty row at the end, or goes to the one there is. */
  add(): void;
  show(view: TableView): void;
  /** Orders the rows anew, as another list or other homes are shown. */
  sort(): void;
}

interface Row {
  readonly element: HTMLTableRowElement;
  show(home: RankedHome): void;
}

/**
 * All homes side by side, over the map, with their facts in fields (spec section 6.10). Rows
 * stay where they are while homes change, and are only ordered anew on request.
 */
export function createHomesTable(
  /** Chooses among saved lists. */
  lists: HTMLElement,
  handlers: Handlers,
): HomesTable {
  const { box: box, header } = dialog(strings.homes, 'homes-table', strings.closeTable);
  let set: ColumnSet = 'facts';
  const sets = element('div', 'tabs');
  sets.setAttribute('role', 'group');
  sets.setAttribute('aria-label', strings.columnSets.name);
  const setButtons = (['facts', 'distances'] as const).map((id) => {
    const choice = button(strings.columnSets[id], () => {
      set = id;
      hint.textContent = strings.tableHints[set];
      problem.textContent = '';
      sort();
    });
    return { id, choice };
  });
  sets.append(...setButtons.map(({ choice }) => choice));
  header.querySelector('h2')?.after(lists, sets);
  const hint = note(strings.tableHints[set]);
  const table = element('table');
  const frame = element('div', 'homes-table-frame', table);
  const none = note('');
  const filterChoice = createFilterControls((filter) => {
    isFiltering = true;
    handlers.onFilter(filter);
  });
  const add = button(strings.addHome, addRow);
  const removeAll = button(strings.removeAllHomes, handlers.onRemoveAll);
  const exportFile = button(strings.exportCsv, handlers.onExport);
  exportFile.title = strings.exportCsvHint;
  const problem = element('p', 'warning');
  problem.setAttribute('role', 'alert');
  const messages = element('div', 'table-messages', problem);
  const foot = element(
    'footer',
    '',
    add,
    messages,
    button(strings.pasteAds, handlers.onPaste),
    exportFile,
    removeAll,
  );
  box.append(hint, filterChoice.element, frame, none, foot);

  let view: TableView | null = null;
  /** Of the rows, by home. Those of homes that are gone wait for being brought back. */
  let order: string[] = [];
  let sorting: { readonly id: string; readonly isDescending: boolean } | null = null;
  let rows = new Map<string, Row>();
  let columns: readonly Column[] = [];
  /** A home that has no address yet, or repeats another. It is not saved. */
  let draft: Listing | null = null;
  let isFiltering = false;

  box.addEventListener('close', () => {
    draft = null;
    problem.textContent = '';
    handlers.onClose();
  });

  const draftHome = (listing: Listing): RankedHome => ({
    listing,
    home: null,
    rank: null,
    range: null,
  });

  function sort(): void {
    if (!view) return;
    const { homes, shown, reachOf } = view;
    const by = sorting && columnsFor(homes, reachOf).find(({ id }) => id === sorting?.id);
    const visible = homes.filter(({ listing }) => shown.has(listing.id));
    const sorted = by ? sortHomes(visible, by, sorting?.isDescending ?? false) : visible;
    order = [...sorted.map(({ listing }) => listing.id), ...(draft ? [draft.id] : [])];
    draw();
  }

  /** Builds all rows anew. What is being typed would be lost, so not while homes are edited. */
  function draw(): void {
    if (!view) return;
    columns = columnsFor(view.homes, view.reachOf).filter((column) => isIn(column, set));
    const head = element('tr');
    for (const column of columns) {
      const isBy = column.id === sorting?.id;
      const cell = element('th', `column-${column.id}`);
      cell.scope = 'col';
      if (isBy) cell.setAttribute('aria-sort', sorting?.isDescending ? 'descending' : 'ascending');
      const choice = button(column.title, () => {
        const isDescending = isBy ? !sorting?.isDescending : (column.isLargestFirst ?? false);
        sorting = { id: column.id, isDescending };
        sort();
        // The button pressed was replaced.
        table.querySelector<HTMLElement>(`[data-column="${CSS.escape(column.id)}"]`)?.focus();
      });
      choice.dataset.column = column.id;
      if (column.hint !== undefined) choice.title = column.hint;
      cell.append(choice);
      head.append(cell);
    }
    head.append(element('td'));
    table.replaceChildren(element('thead', '', head), element('tbody'));
    rows = new Map();
    update();
  }

  /** Puts present values in the rows, adds those of new homes and takes away those of removed ones. */
  function update(): void {
    if (!view) return;
    const body = table.tBodies[0];
    if (!body) return;
    const homes = new Map(view.homes.map((home) => [home.listing.id, home]));
    if (draft) homes.set(draft.id, draftHome(draft));
    for (const id of view.shown) if (!order.includes(id)) order.push(id);
    for (const [id, row] of rows)
      if (!homes.has(id)) {
        row.element.remove();
        rows.delete(id);
      }
    let last: Element | null = null;
    for (const id of order) {
      const home = homes.get(id);
      if (!home) continue;
      let row = rows.get(id);
      if (!row) {
        row = createRow(id, home);
        rows.set(id, row);
        if (last) last.after(row.element);
        else body.prepend(row.element);
      }
      row.show(home);
      last = row.element;
    }
    for (const { id, choice } of setButtons)
      choice.setAttribute('aria-pressed', String(id === set));
    const hasHomes = view.homes.length > 0;
    frame.hidden = rows.size === 0;
    none.hidden = rows.size > 0;
    none.textContent = hasHomes ? strings.noneFits : strings.noHomes;
    filterChoice.element.hidden = !hasHomes;
    exportFile.hidden = !hasHomes;
    removeAll.hidden = !hasHomes;
  }

  function createRow(id: string, first: RankedHome): Row {
    const row = element('tr');
    row.dataset.id = id;
    let current = first;
    const cells = columns.map((column) => {
      const cell = element('td', column.isText ? 'is-text' : '');
      cell.classList.add(`column-${column.id}`);
      row.append(cell);
      if (column.field === undefined) {
        const swatch = element('span', 'legend-swatch');
        const text = element('span');
        if (column.id === 'score') cell.append(swatch);
        cell.append(text);
        return (home: RankedHome) => {
          text.textContent = column.text(home);
          const color = view?.colorOf(home);
          swatch.hidden = color === undefined;
          swatch.style.background = color ?? '';
        };
      }
      const field = createField(column.field, first.listing, {
        onChange: (change) => edit(id, change),
        onProblem: (text) => (problem.textContent = text ?? ''),
        onEnter(isUp) {
          const near = isUp ? row.previousElementSibling : row.nextElementSibling;
          near?.querySelector<HTMLElement>(`[data-field="${column.field}"]`)?.focus();
        },
      });
      const { input } = field;
      // Row after row, an example would look like a fact.
      if (column.field !== 'address') input.removeAttribute('placeholder');
      input.addEventListener('focus', () => {
        if (!(input instanceof HTMLSelectElement)) input.select();
      });
      cell.append(input);
      const remark = element('span', 'warning');
      if (column.id === 'address') cell.append(remark);
      return (home: RankedHome) => {
        field.show(home.listing);
        remark.textContent = (home.listing === draft ? null : view?.remarkOf(home)) ?? '';
        // It may be cut short.
        if (column.id === 'note' || column.id === 'address') input.title = input.value;
      };
    });
    const show = button(
      strings.showHome,
      () => {
        box.close();
        handlers.onSelect(id);
      },
      'link',
    );
    const remove = iconButton('×', '', () => {
      const next = row.nextElementSibling ?? row.previousElementSibling;
      if (id === draft?.id) {
        draft = null;
        problem.textContent = '';
        update();
      } else handlers.onRemove(id);
      (next?.querySelector<HTMLElement>('.close') ?? add).focus();
    });
    row.append(element('td', 'column-actions', show, ' ', remove));
    return {
      element: row,
      show(home) {
        current = home;
        const { listing } = current;
        row.classList.toggle('is-selected', id === view?.selected);
        row.classList.toggle('is-out', listing.rating === 'no');
        for (const update of cells) update(home);
        show.hidden = listing === draft;
        show.setAttribute('aria-label', strings.showHomeAt(listing.address));
        remove.setAttribute('aria-label', strings.removeHomeAt(listing.address));
      },
    };
  }

  function edit(id: string, change: Change): void {
    for (const row of rows.values()) row.element.classList.remove('is-repeated');
    if (id !== draft?.id) {
      handlers.onChange(id, change);
      return;
    }
    draft = applyChange(draft, change);
    rows.get(id)?.show(draftHome(draft));
    if (draft.address === '') return;
    const home = draft;
    draft = null;
    const same = handlers.onAdd(home);
    if (!same) return;
    // It stays a draft, and may turn out to be another home.
    draft = home;
    problem.textContent = strings.homeRepeated(same.address);
    const row = rows.get(same.id)?.element;
    row?.classList.add('is-repeated');
    row?.scrollIntoView({ block: 'nearest' });
  }

  function addRow(): void {
    if (!view) return;
    if (!draft) {
      const today = finnishDate();
      draft = {
        ...emptyAd(view.kind),
        id: crypto.randomUUID(),
        source: 'manual',
        address: '',
        housingType: 'flat',
        position: null,
        accuracy: null,
        rating: null,
        note: '',
        firstSeen: today,
        lastSeen: today,
      };
      order.push(draft.id);
      if (set !== 'facts') {
        set = 'facts';
        hint.textContent = strings.tableHints[set];
        draw();
      } else update();
    }
    const row = rows.get(draft.id)?.element;
    row?.scrollIntoView({ block: 'nearest' });
    row?.querySelector<HTMLElement>('[data-field="address"]')?.focus();
  }

  function open(): void {
    if (box.open) return;
    handlers.onOpen();
    box.showModal();
    sort();
  }

  return {
    element: box,
    messages,
    open,
    add() {
      open();
      addRow();
    },
    show(next) {
      view = next;
      filterChoice.show(next.filter);
      if (!box.open) return;
      const ids = columnsFor(next.homes, next.reachOf)
        .filter((column) => isIn(column, set))
        .map(({ id }) => id);
      const isOther = ids.join() !== columns.map(({ id }) => id).join();
      if (isFiltering) {
        isFiltering = false;
        sort();
        // What is being typed would be lost.
      } else if (isOther && !table.contains(document.activeElement)) draw();
      else update();
    },
    sort() {
      problem.textContent = '';
      if (box.open) sort();
    },
  };
}
