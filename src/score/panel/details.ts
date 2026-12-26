import { button, element, iconButton, note, title } from '../../dom';
import type { LonLat } from '../../geo';
import { strings } from '../../strings';
import { scoreRows } from '../card';
import type { TripText } from '../trips';
import { describeResult, type Criterion, type ScoredPlace } from '../view';

export interface SelectedPlace {
  /** Of its row in the results. */
  readonly key: string;
  readonly title: string;
  /** Goes below the title. */
  readonly facts: string;
  /** Null while there is no score. */
  readonly scored: ScoredPlace | null;
  /** What it was scored by. */
  readonly criteria: readonly Criterion[];
  /** Why there is no score. */
  readonly problem?: string;
  /** Of the score, as on the map. */
  readonly color?: string | undefined;
  /** How it does among others, with an explanation. */
  readonly standing?: { readonly text: string; readonly note: string | null };
  /** Where its trips start. */
  readonly position?: LonLat;
  /** Its place in the list; left out when it is not there. */
  readonly step?: { readonly at: number; readonly of: number; go(by: 1 | -1): void };
  /**
   * Controls with a state of their own, such as a text field. While the same element is
   * given again it stays in place, with its focus and what is being typed.
   */
  readonly controls?: HTMLElement;
  /** The controls are for editing its facts, and take the place of the rest. */
  readonly isEditing?: boolean;
  /** Goes last. */
  readonly actions?: readonly HTMLElement[];
}

interface Handlers {
  onBack(): void;
  onRetryTrips(): void;
}

/** One home or area, with what its score is made of. */
export function createDetails({ onBack, onRetryTrips }: Handlers) {
  const position = element('span', 'note');
  let step: SelectedPlace['step'];
  const previous = iconButton('‹', strings.previousPlace, () => step?.go(-1));
  const next = iconButton('›', strings.nextPlace, () => step?.go(1));
  const steps = element('span', 'steps', position, previous, next);
  const top = element('header', '', button(strings.backTo(strings.results), onBack, 'back'), steps);
  const heading = title('h2');
  const swatch = element('span', 'legend-swatch');
  const score = element('strong');
  const result = element('span', 'result', swatch, score);
  const facts = note('');
  const problem = element('p');
  const controls = element('div', 'controls');
  const rows = element('div');
  const why = element('section', '', element('h3', '', strings.whyScore), rows);
  const trips = element('div', 'trips');
  const route = element('details', 'route', element('summary', '', strings.route), trips);
  const standing = element('p');
  const standingNote = note('');
  const actions = element('div', 'actions');
  const scroll = element(
    'div',
    'score-body details',
    element('div', 'place-title', heading, result),
    facts,
    problem,
    controls,
    why,
    route,
    standing,
    standingNote,
    actions,
  );
  const own = element('div', 'score-view', top, scroll);

  let footnotes: ReadonlyMap<string, string> = new Map();
  let shown: SelectedPlace | null = null;

  function showRows(): void {
    rows.replaceChildren(
      ...(shown?.scored ? [scoreRows(shown.scored, shown.criteria, footnotes, true)] : []),
    );
  }
  function showText(place: HTMLElement, text: string | null | undefined): void {
    place.textContent = text ?? '';
    place.hidden = !text;
  }

  return {
    element: own,
    heading,
    scroll,
    show(place: SelectedPlace) {
      shown = place;
      ({ step } = place);
      steps.hidden = !step;
      position.textContent = step ? strings.placeOf(step.at, step.of) : '';
      previous.disabled = next.disabled = (step?.of ?? 0) < 2;
      heading.textContent = place.title;
      const { scored, isEditing = false } = place;
      score.textContent = scored ? describeResult(scored.result) : '';
      swatch.hidden = place.color === undefined;
      swatch.style.background = place.color ?? '';
      showText(facts, place.facts);
      showText(problem, place.problem);
      if (controls.firstChild !== (place.controls ?? null))
        controls.replaceChildren(...(place.controls ? [place.controls] : []));
      controls.hidden = !place.controls;
      why.hidden = isEditing || !scored;
      showRows();
      showText(standing, isEditing ? null : place.standing?.text);
      showText(standingNote, isEditing ? null : place.standing?.note);
      route.hidden = isEditing || trips.children.length === 0;
      actions.replaceChildren(...(isEditing ? [] : (place.actions ?? [])));
      actions.hidden = actions.children.length === 0;
    },
    /** `known` is what goes below the travel times, by criterion. */
    showTrips(list: readonly TripText[], known: ReadonlyMap<string, string>, canRetry: boolean) {
      footnotes = known;
      showRows();
      trips.replaceChildren(
        ...list.flatMap(({ title, legs, remark }) => [
          element('p', 'mode', title),
          ...(legs.length === 0
            ? []
            : [
                element(
                  'ul',
                  '',
                  ...legs.map(({ text, color }) => {
                    const item = element('li', '', text);
                    if (color !== null) item.style.setProperty('--line', color);
                    return item;
                  }),
                ),
              ]),
          ...(remark === null ? [] : [note(remark)]),
        ]),
        ...(canRetry ? [button(strings.retry, onRetryTrips)] : []),
      );
      route.hidden = (shown?.isEditing ?? false) || trips.children.length === 0;
    },
  };
}
