import { strings } from '../strings';
import { button } from './panel';
import { MAX_NOTE_LENGTH, ratings, type Listing, type Rating } from './types';

/** Which homes to show, by their rating. */
export const filters = ['all', 'without-no', 'liked'] as const;
export type RatingFilter = (typeof filters)[number];

export function passes({ rating }: Pick<Listing, 'rating'>, filter: RatingFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'without-no':
      return rating !== 'no';
    case 'liked':
      return rating === 'yes' || rating === 'maybe';
  }
}

export interface FilterChoice {
  readonly element: HTMLElement;
  show(filter: RatingFilter): void;
}

export function createFilter(onFilter: (filter: RatingFilter) => void): FilterChoice {
  const choice = document.createElement('select');
  choice.append(
    ...filters.map((filter) => {
      const option = document.createElement('option');
      option.value = filter;
      option.textContent = strings.ratingFilters[filter];
      return option;
    }),
  );
  choice.addEventListener('input', () =>
    onFilter(filters.find((filter) => filter === choice.value) ?? 'all'),
  );
  const label = document.createElement('label');
  label.className = 'rating-filter';
  label.append(strings.show, choice);
  return {
    element: label,
    show(filter) {
      choice.value = filter;
    },
  };
}

export interface VerdictControls {
  readonly element: HTMLElement;
  show(rating: Rating | null): void;
}

/** What the user thinks of one home: a rating and a note, which is passed on at every key. */
export function createVerdict(
  { address, note }: Pick<Listing, 'address' | 'note'>,
  handlers: { onRating(rating: Rating | null): void; onNote(note: string): void },
): VerdictControls {
  let current: Rating | null = null;
  const buttons = ratings.map((rating) => {
    const choice = button(strings.ratings[rating], () =>
      // Pressing the same one again takes it back.
      handlers.onRating(current === rating ? null : rating),
    );
    choice.className = `rating rating-${rating}`;
    return { rating, choice };
  });
  const group = document.createElement('div');
  group.className = 'ratings';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', strings.ratingOf(address));
  group.append(...buttons.map(({ choice }) => choice));

  const input = document.createElement('textarea');
  input.rows = 2;
  input.maxLength = MAX_NOTE_LENGTH;
  input.placeholder = strings.notePlaceholder;
  input.setAttribute('aria-label', strings.noteOn(address));
  input.value = note;
  input.addEventListener('input', () => handlers.onNote(input.value));

  const element = document.createElement('div');
  element.className = 'verdict-controls';
  element.append(group, input);
  return {
    element,
    show(rating) {
      current = rating;
      for (const { rating: own, choice } of buttons)
        choice.setAttribute('aria-pressed', String(own === rating));
    },
  };
}
