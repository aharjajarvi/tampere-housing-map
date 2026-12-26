import { strings } from '../strings';
import { formatDate } from '../time';
import { button } from './panel';
import { ratings } from './types';
import { createFilterControls, type FilterView, type HomeFilter } from './filters';
import type { ReachOf } from './reach';
import { describeRank, isRightOfOccupancy, pricePerM2, type RankedHome } from './rank';

/** One column: what it shows, and what it is sorted by. */
interface Column {
  readonly id: string;
  readonly title: string;
  /** Explains the title. */
  readonly hint?: string;
  /** Sorting starts from the largest. */
  readonly isLargestFirst?: boolean;
  readonly isText?: boolean;
  text(home: RankedHome): string;
  /** Null goes last, whichever way it is sorted. */
  value(home: RankedHome): number | string | null;
}

const number = (value: number | null, digits = 0) =>
  value === null
    ? strings.noValue
    : value.toLocaleString('en-GB', {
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
  const columns: Column[] = [
    {
      id: 'rank',
      title: strings.columns.rank,
      hint: strings.rankRangeNote,
      text: (home) => describeRank(home) ?? strings.noValue,
      value: ({ rank }) => rank,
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
      title: strings.columns.rating,
      text: ({ listing: { rating } }) =>
        rating === null ? strings.noValue : strings.ratings[rating],
      // "Yes" first.
      value: ({ listing: { rating } }) => (rating === null ? null : ratings.indexOf(rating)),
    },
    {
      id: 'address',
      title: strings.columns.address,
      isText: true,
      text: ({ listing }) => listing.address,
      value: ({ listing }) => listing.address,
    },
    {
      id: 'price',
      title: strings.columns.price,
      text: ({ listing }) =>
        listing.priceEur === null
          ? strings.noValue
          : number(listing.priceEur, Number.isInteger(listing.priceEur) ? 0 : 2),
      value: ({ listing }) => listing.priceEur,
    },
    {
      id: 'area',
      title: strings.columns.area,
      isLargestFirst: true,
      text: ({ listing }) => number(listing.areaM2),
      value: ({ listing }) => listing.areaM2,
    },
    {
      id: 'perM2',
      title: strings.columns.perM2,
      text({ listing }) {
        if (isRightOfOccupancy(listing)) return strings.occupancy;
        const perM2 = pricePerM2(listing);
        return listing.kind === 'sale'
          ? number(perM2 && Math.round(perM2))
          : (perM2?.toFixed(2) ?? strings.noValue);
      },
      value: ({ listing }) => pricePerM2(listing),
    },
    {
      id: 'aboveArea',
      title: strings.columns.aboveArea,
      hint: strings.aboveAreaHint,
      text(home) {
        const share = aboveArea(home);
        return share === null ? strings.noValue : strings.signedPercent(share);
      },
      value: aboveArea,
    },
    {
      id: 'rooms',
      title: strings.columns.rooms,
      isLargestFirst: true,
      text: ({ listing }) => number(listing.rooms),
      value: ({ listing }) => listing.rooms,
    },
    {
      id: 'floor',
      title: strings.columns.floor,
      isLargestFirst: true,
      text: ({ listing }) => listing.floor ?? strings.noValue,
      value: ({ listing }) => (listing.floor === null ? null : parseInt(listing.floor, 10)),
    },
    {
      id: 'year',
      title: strings.columns.year,
      isLargestFirst: true,
      text: ({ listing }) => listing.buildYear?.toString() ?? strings.noValue,
      value: ({ listing }) => listing.buildYear,
    },
    {
      id: 'free',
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
    ...(reachOf === null
      ? []
      : [
          {
            id: 'reach',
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
    {
      id: 'note',
      title: strings.columns.note,
      isText: true,
      text: ({ listing: { note } }) => note.trim(),
      value: ({ listing: { note } }) => note.trim() || null,
    },
  ];
  // Ads of homes for sale do not tell when they come free.
  const hasDates = homes.some(({ listing }) => listing.available !== null);
  return hasDates ? columns : columns.filter(({ id }) => id !== 'free');
}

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
  onRemove(id: string): void;
  onFilter(filter: HomeFilter): void;
}

export interface HomesTable {
  readonly element: HTMLDialogElement;
  open(): void;
  /** `homes` are those that pass the filter; `hasHomes` tells whether there are any at all. */
  show(
    homes: readonly RankedHome[],
    selected: string | null,
    filter: FilterView,
    hasHomes: boolean,
    /** Travel times from the chosen place; null when there are none. */
    reachOf: ReachOf | null,
  ): void;
}

/** All homes side by side, over the map. A click on a column's title sorts by it. */
export function createHomesTable(handlers: Handlers): HomesTable {
  const dialog = document.createElement('dialog');
  dialog.className = 'homes-table';
  const title = document.createElement('h2');
  title.textContent = strings.homes;
  dialog.setAttribute('aria-label', strings.homes);
  const close = button('×', () => dialog.close());
  close.className = 'close';
  close.setAttribute('aria-label', strings.closeTable);
  const header = document.createElement('header');
  header.append(title, close);
  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = strings.tableNote;
  const table = document.createElement('table');
  const frame = document.createElement('div');
  frame.className = 'homes-table-frame';
  frame.append(table);
  const filterChoice = createFilterControls(handlers.onFilter);
  dialog.append(header, note, filterChoice.element, frame);
  // A click outside the box lands on the dialog itself.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close();
  });

  let homes: readonly RankedHome[] = [];
  let selected: string | null = null;
  let reachOf: ReachOf | null = null;
  let sorting = { id: 'rank', isDescending: false };

  function render(): void {
    const columns = columnsFor(homes, reachOf);
    // A criterion may have been switched off since.
    const by = columns.find(({ id }) => id === sorting.id) ?? columns[0];
    if (!by) return;
    const head = document.createElement('tr');
    for (const column of columns) {
      const isBy = column === by;
      const cell = document.createElement('th');
      cell.scope = 'col';
      if (column.isText) cell.className = 'is-text';
      if (isBy) cell.setAttribute('aria-sort', sorting.isDescending ? 'descending' : 'ascending');
      const sort = button(column.title, () => {
        const isDescending = isBy ? !sorting.isDescending : (column.isLargestFirst ?? false);
        sorting = { id: column.id, isDescending };
        render();
        // The button pressed was replaced.
        table.querySelector<HTMLElement>(`[data-column="${CSS.escape(column.id)}"]`)?.focus();
      });
      sort.dataset.column = column.id;
      if (column.hint !== undefined) sort.title = column.hint;
      cell.append(sort);
      head.append(cell);
    }
    head.append(document.createElement('td'));

    const rows = sortHomes(homes, by, sorting.isDescending).map((home) => {
      const { id, address, url } = home.listing;
      const row = document.createElement('tr');
      row.classList.toggle('is-selected', id === selected);
      row.classList.toggle('is-out', home.listing.rating === 'no');
      for (const column of columns) {
        const cell = row.insertCell();
        const text = column.text(home);
        if (column.id === 'address') {
          cell.className = 'is-text';
          const go = button(text, () => {
            dialog.close();
            handlers.onSelect(id);
          });
          go.className = 'link';
          cell.append(go);
        } else cell.textContent = text;
        if (column.id === 'note') {
          cell.className = 'is-text home-note';
          // It may be cut short.
          cell.title = text;
        }
      }
      const actions = row.insertCell();
      if (url !== null) actions.append(adLink(url), ' ');
      const remove = button('×', () => handlers.onRemove(id));
      remove.className = 'close';
      remove.setAttribute('aria-label', strings.removeHomeAt(address));
      actions.append(remove);
      return row;
    });
    const top = document.createElement('thead');
    top.append(head);
    const body = document.createElement('tbody');
    body.append(...rows);
    table.replaceChildren(top, body);
  }

  return {
    element: dialog,
    open() {
      render();
      dialog.showModal();
    },
    show(next, id, filter, hasHomes, nextReach) {
      homes = next;
      reachOf = nextReach;
      selected = id;
      filterChoice.show(filter);
      if (!dialog.open) return;
      if (!hasHomes) dialog.close();
      else render();
    },
  };
}

export function adLink(url: string): HTMLAnchorElement {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.textContent = strings.openAd;
  return link;
}
