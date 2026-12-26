import { element } from '../dom';
import { strings } from '../strings';
import { describeResult, type Criterion, type ScoredPlace } from './view';

/** What to show of a home that stands at the place. */
export interface HomeFacts {
  readonly name: string;
  readonly facts: string;
  readonly rank: string;
  /** Other homes at the same address, one line each. */
  readonly others: readonly string[];
}

/** What the hover box shows of a place: its score, and a bar for each criterion in use. */
export function scoreCard(
  { place, result }: ScoredPlace,
  criteria: readonly Criterion[],
  /** The place's colour on the map, and the share of places at least as good, from 0 to 1. */
  { color, topShare }: { readonly color: string | undefined; readonly topShare: number | null },
  {
    home,
    trips,
  }: {
    readonly home?: HomeFacts;
    /** What is known of the trips, by criterion. */
    readonly trips?: ReadonlyMap<string, string>;
  } = {},
): HTMLElement {
  const card = element('div', 'score-card');
  const top = element('div', 'score-card-top');
  const swatch = element('span', 'legend-swatch');
  if (color !== undefined) swatch.style.background = color;
  swatch.hidden = color === undefined;
  const score = element('strong', '', describeResult(result));
  const rank = home?.rank ?? (topShare === null ? '' : describeShare(topShare));
  top.append(swatch, score, element('span', 'score-card-rank', rank));
  card.append(element('div', 'score-card-name', home?.name ?? place.areaName));
  if (home) card.append(element('div', 'score-card-name', home.facts));
  card.append(top);

  card.append(scoreRows({ place, result }, criteria, trips));
  for (const other of home?.others ?? []) card.append(element('div', 'score-card-other', other));
  return card;
}

/** The share of places at least as good, from 0 to 1, in words. */
export function describeShare(topShare: number): string {
  return strings.topShare(Math.max(1, Math.ceil(topShare * 100)));
}

/** A name, a bar for the points and the value of each criterion in use. */
export function scoreRows(
  { place, result }: ScoredPlace,
  criteria: readonly Criterion[],
  trips?: ReadonlyMap<string, string>,
  /** Tells all there is to tell, on as many lines as it takes. */
  isFull = false,
): HTMLElement {
  const rows = element('div', isFull ? 'score-card-rows is-full' : 'score-card-rows');
  for (const { id, value, points, rulesOut } of result.parts) {
    const criterion = criteria.find((candidate) => candidate.id === id);
    if (!criterion) continue;
    const bar = element('span', points === null ? 'score-bar is-missing' : 'score-bar');
    bar.setAttribute('role', 'img');
    const words = points === null ? strings.unknown : strings.points(Math.round(points));
    bar.setAttribute('aria-label', words);
    if (isFull) bar.title = words;
    const fill = element('span');
    // Without points the track stays empty and dashed, unlike a bar of no length.
    fill.style.width = `${Math.round(points ?? 0)}%`;
    bar.append(fill);
    rows.append(
      element('span', 'score-card-label', criterion.brief),
      bar,
      element('span', rulesOut ? 'warning' : '', criterion.summarize(value, place)),
    );
    const footnotes = [
      criterion.footnote?.(place, trips?.get(id)),
      ...(isFull ? [criterion.remark?.(value, place), rulesOut ? strings.beyondLimit : ''] : []),
    ].filter((text) => text !== undefined && text !== '');
    if (footnotes.length > 0)
      rows.append(element('span', 'score-card-footnote', footnotes.join(' · ')));
  }
  return rows;
}
