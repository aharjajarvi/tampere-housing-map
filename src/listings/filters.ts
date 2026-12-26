import type { PriceKind } from '../score/settings';
import { strings } from '../strings';
import { button, option } from '../dom';
import { readAmount } from './amount';
import { isRightOfOccupancy } from './rank';
import type { ReachOf } from './reach';
import type { Listing } from './types';
import { filters as ratingFilters, passes, type RatingFilter } from './verdict';

/** Both ends belong to the range; null leaves an end open. */
export interface Limits {
  readonly min: number | null;
  readonly max: number | null;
}

/** Which homes to show. It changes neither scores nor ranks. */
export interface HomeFilter {
  readonly rating: RatingFilter;
  /** A sale price and a rent have limits of their own, as a list can hold homes of both kinds. */
  readonly price: Readonly<Record<PriceKind, Limits>>;
  readonly area: Limits;
  /** Only homes within the travel time that is chosen for the map. */
  readonly isWithinReach: boolean;
}

const open: Limits = { min: null, max: null };
export const noFilter: HomeFilter = {
  rating: 'all',
  price: { sale: open, rent: open },
  area: open,
  isWithinReach: false,
};

/** How many of its parts are in use. */
export function countFilters({ rating, price, area, isWithinReach }: HomeFilter): number {
  const isUsed = ({ min, max }: Limits) => min !== null || max !== null;
  return [
    rating !== 'all',
    isUsed(price.sale) || isUsed(price.rent),
    isUsed(area),
    isWithinReach,
  ].filter(Boolean).length;
}

export interface Filtered {
  readonly isShown: boolean;
  /** Shown only because a value that the filter asks for is not known. */
  readonly isUnsure: boolean;
}

export function applyFilter(
  listing: Listing,
  filter: HomeFilter,
  /** Travel time from the chosen place, and the longest one wanted; null while not known. */
  reach: { readonly of: ReachOf; readonly maxSeconds: number } | null,
): Filtered {
  // The payment for a right of occupancy is not a price.
  const price = isRightOfOccupancy(listing) ? null : listing.priceEur;
  const checks = [
    isWithin(price, filter.price[listing.kind]),
    isWithin(listing.areaM2, filter.area),
    filter.isWithinReach
      ? isWithin(reach?.of(listing)?.seconds ?? null, { min: null, max: reach?.maxSeconds ?? 0 })
      : true,
  ];
  const isShown = passes(listing, filter.rating) && !checks.includes(false);
  return { isShown, isUnsure: isShown && checks.includes(null) };
}

/** Null when it cannot be told. */
function isWithin(value: number | null, { min, max }: Limits): boolean | null {
  if (min === null && max === null) return true;
  return value === null ? null : value >= (min ?? -Infinity) && value <= (max ?? Infinity);
}

export interface FilterView {
  readonly filter: HomeFilter;
  /** Whether the price is a sale price or a rent. */
  readonly kind: PriceKind;
  /** What the travel-time filter does, or why it cannot be used. */
  readonly reach: { readonly text: string; readonly canUse: boolean };
  /** How many homes are shown. Empty when all are. */
  readonly result: string;
}

export interface FilterControls {
  readonly element: HTMLElement;
  show(view: FilterView): void;
}

export function createFilterControls(onFilter: (filter: HomeFilter) => void): FilterControls {
  let filter = noFilter;
  let kind: PriceKind = 'sale';

  const rating = document.createElement('select');
  rating.append(...ratingFilters.map((id) => option(id, strings.ratingFilters[id])));
  rating.addEventListener('input', () => {
    const chosen = ratingFilters.find((id) => id === rating.value) ?? 'all';
    onFilter({ ...filter, rating: chosen });
  });
  const ratingLabel = document.createElement('label');
  ratingLabel.append(strings.show, rating);

  const price = createRange((limits) =>
    onFilter({ ...filter, price: { ...filter.price, [kind]: limits } }),
  );
  const area = createRange((limits) => onFilter({ ...filter, area: limits }));
  area.setTitle(strings.filterArea);

  const within = document.createElement('input');
  within.type = 'checkbox';
  within.addEventListener('input', () => onFilter({ ...filter, isWithinReach: within.checked }));
  const withinText = document.createElement('span');
  const withinLabel = document.createElement('label');
  withinLabel.append(within, withinText);

  const result = document.createElement('span');
  result.setAttribute('role', 'status');
  const clear = button(strings.clearFilters, () => {
    // Also what could not be read as a number.
    price.clear();
    area.clear();
    onFilter(noFilter);
  });
  const foot = document.createElement('div');
  foot.className = 'filter-result note';
  foot.append(result, clear);

  const element = document.createElement('div');
  element.className = 'home-filter';
  element.append(ratingLabel, price.element, area.element, withinLabel, foot);
  return {
    element,
    show(view) {
      ({ filter, kind } = view);
      rating.value = filter.rating;
      price.setTitle(strings.filterPrice[kind]);
      price.show(filter.price[kind]);
      area.show(filter.area);
      within.checked = filter.isWithinReach;
      // It can always be switched off.
      within.disabled = !view.reach.canUse && !filter.isWithinReach;
      withinText.textContent = view.reach.text;
      result.textContent = view.result;
      foot.hidden = JSON.stringify(filter) === JSON.stringify(noFilter);
    },
  };
}

/** Two fields, "from" and "to". */
function createRange(onLimits: (limits: Limits) => void) {
  const title = document.createElement('span');
  const field = () => {
    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.autocomplete = 'off';
    input.addEventListener('input', () => {
      for (const each of [min, max])
        each.setAttribute(
          'aria-invalid',
          String(each.value.trim() !== '' && readAmount(each.value) === null),
        );
      onLimits({ min: readAmount(min.value), max: readAmount(max.value) });
    });
    return input;
  };
  const min = field();
  const max = field();
  min.placeholder = strings.from;
  max.placeholder = strings.to;
  const element = document.createElement('div');
  element.className = 'range-filter';
  element.append(title, min, '–', max);

  /** Leaves alone what is being typed, such as "12,". */
  function put(input: HTMLInputElement, value: number | null): void {
    if (readAmount(input.value) === value) return;
    input.value = value?.toString() ?? '';
    input.removeAttribute('aria-invalid');
  }
  return {
    element,
    setTitle(text: string) {
      title.textContent = text;
      min.setAttribute('aria-label', `${text}, ${strings.from}`);
      max.setAttribute('aria-label', `${text}, ${strings.to}`);
    },
    show(limits: Limits) {
      put(min, limits.min);
      put(max, limits.max);
    },
    clear() {
      for (const input of [min, max]) {
        input.value = '';
        input.removeAttribute('aria-invalid');
      }
    },
  };
}
