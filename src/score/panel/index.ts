import { button, element } from '../../dom';
import type { LonLat } from '../../geo';
import type { DwellingType } from '../../prices/types';
import type { PlaceSearch } from '../../routing/placeSearch';
import { createSheet, type Sheet } from '../../sheet';
import { strings } from '../../strings';
import type { DateRange } from '../../time';
import type { PriceKind, ScoreSettings } from '../settings';
import type { SourceInfo } from '../sources';
import type { TripText } from '../trips';
import {
  createCriteria,
  type CriteriaHandlers,
  type RequestStatus,
  type TravelMode,
} from './criteria';
import { createDetails, type SelectedPlace } from './details';
import { createResults, type AreasView, type ResultTab, type SummaryPart } from './results';
import { createDestinationSearch } from './search';

export type { ResultTab, SelectedPlace, SummaryPart };

/** Of which the panel shows one at a time (spec section 6.10). */
export type PanelView = 'results' | 'details' | 'criteria';

interface Handlers extends CriteriaHandlers {
  onClose(): void;
  onAddDestination(name: string, position: LonLat): void;
  /** The next click on the map sets a destination. */
  onPickDestination(): void;
  onWithoutDestination(): void;
  onOnlyTampere(isOnly: boolean): void;
  onArea(cell: string): void;
  onDeselect(): void;
  onRetryTrips(): void;
  onRetryAll(): void;
  /** The sheet of narrow windows has another height. */
  onSheet(): void;
}

interface Options {
  readonly dates: DateRange;
  /** Times by bike and car to destinations. */
  readonly hasStreetTimes: boolean;
  /** The same to what is nearby. */
  readonly hasRides: boolean;
  /** Whether walks nearby follow streets, and are not estimates. */
  readonly isAlongStreets: boolean;
  /** Null when addresses would have to be sent to someone else. */
  readonly search: PlaceSearch | null;
  /** Filled by whoever adds homes. */
  readonly homes?: HTMLElement;
  /** Chooses among saved settings. */
  readonly profiles?: HTMLElement;
  /** Tells when they were not saved. */
  readonly warning?: HTMLElement;
}

export interface ScorePanel {
  readonly view: PanelView;
  readonly sheet: Sheet;
  /** Puts the focus on the title of the view. */
  focus(): void;
  showTab(tab: ResultTab): void;
  showHomeCount(count: number): void;
  showCriteria(id?: string): void;
  /** Opens the card of a destination, for giving it a name. */
  nameDestination(id: string): void;
  showResults(): void;
  /** Rebuilds "What matters", and the summary of it. */
  showSettings(
    settings: ScoreSettings,
    /** The timetable's day in use. */
    date: string,
    typesFor: (kind: PriceKind) => readonly DwellingType[],
  ): void;
  showSummary(parts: readonly SummaryPart[]): void;
  /** Whether to ask for a first destination in place of the areas. */
  showQuestion(isAsked: boolean): void;
  showSources(sources: readonly SourceInfo[]): void;
  showStatus(id: string, by: TravelMode, status: RequestStatus): void;
  /** Tells in every view that something does not answer. Null when all does. */
  showProblem(text: string | null): void;
  /** Tells in every view what a click on the map will do. */
  showPicking(text: string | null, onCancel?: () => void): void;
  showAreas(areas: AreasView): void;
  /** Shows a place in detail, or goes back to the results. */
  showSelected(place: SelectedPlace | null): void;
  /** Trips of the selected place, and what they add to its travel times. */
  showTrips(
    trips: readonly TripText[],
    known: ReadonlyMap<string, string>,
    canRetry: boolean,
  ): void;
}

/** Fills `container` with the area score's results, details and criteria. */
export function createScorePanel(
  container: HTMLElement,
  handlers: Handlers,
  {
    dates,
    hasStreetTimes,
    hasRides,
    isAlongStreets,
    search,
    homes = element('section'),
    profiles = element('div'),
    warning = element('p'),
  }: Options,
): ScorePanel {
  const newSearch = () =>
    createDestinationSearch(search, {
      onPick(name, position) {
        criteria.closeSearch();
        handlers.onAddDestination(name, position);
      },
      onMap() {
        criteria.closeSearch();
        handlers.onPickDestination();
      },
    });
  const results = createResults(
    { ...handlers, onEdit: showCriteria },
    { homes, profiles, warning, search: newSearch() },
  );
  const details = createDetails({
    onBack: handlers.onDeselect,
    onRetryTrips: handlers.onRetryTrips,
  });
  const criteria = createCriteria(handlers, {
    dates,
    hasStreetTimes,
    hasRides,
    isAlongStreets,
    search: newSearch(),
    onDone: () => go('results'),
  });
  const views = { results, details, criteria };

  const problem = element('div', 'notice');
  problem.setAttribute('role', 'alert');
  problem.hidden = true;
  const picking = element('div', 'notice');
  picking.setAttribute('role', 'status');
  picking.hidden = true;
  const sheet = createSheet(container, handlers.onSheet);
  container.replaceChildren(
    sheet.handle,
    problem,
    picking,
    results.element,
    details.element,
    criteria.element,
  );

  let view: PanelView = 'results';
  /** What was in detail last, to go back to. */
  let lastKey: string | null = null;
  let resultScroll = 0;
  let problemText: string | null = null;

  function show(): void {
    for (const [id, each] of Object.entries(views)) each.element.hidden = id !== view;
  }
  function go(next: PanelView): void {
    if (next === view) return;
    const before = view;
    // The browser forgets it for what is hidden.
    if (before === 'results') resultScroll = results.scroll.scrollTop;
    view = next;
    show();
    if (sheet.height === 'strip') sheet.set('half');
    if (next === 'results') results.scroll.scrollTop = resultScroll;
    else views[next].scroll.scrollTop = 0;
    if (next === 'results' && before === 'details' && lastKey !== null && results.focusOn(lastKey))
      return;
    views[next].heading.focus({ preventScroll: true });
  }
  function showCriteria(id?: string): void {
    go('criteria');
    if (id !== undefined) criteria.open(id);
  }
  show();

  return {
    get view() {
      return view;
    },
    sheet,
    focus: () => views[view].heading.focus({ preventScroll: true }),
    showTab: results.showTab,
    showHomeCount: results.showHomeCount,
    showCriteria,
    nameDestination(id) {
      showCriteria(id);
      criteria.focusOn(id);
    },
    showResults: () => go('results'),
    showSettings: criteria.showSettings,
    showSummary: results.showSummary,
    showQuestion: results.showQuestion,
    showSources: criteria.showSources,
    showStatus: criteria.showStatus,
    showProblem(text) {
      // Said once, not whenever scores change.
      if (text === problemText) return;
      problemText = text;
      problem.hidden = text === null;
      problem.replaceChildren(
        ...(text === null
          ? []
          : [element('p', 'warning', text), button(strings.retry, handlers.onRetryAll)]),
      );
    },
    showPicking(text, onCancel) {
      picking.hidden = text === null;
      picking.replaceChildren(
        ...(text === null
          ? []
          : [element('p', '', text), ...(onCancel ? [button(strings.cancel, onCancel)] : [])]),
      );
    },
    showAreas: results.showAreas,
    showSelected(place) {
      if (!place) {
        if (view === 'details') go('results');
        return;
      }
      if (lastKey !== place.key) details.scroll.scrollTop = 0;
      lastKey = place.key;
      details.show(place);
      go('details');
    },
    showTrips: details.showTrips,
  };
}
