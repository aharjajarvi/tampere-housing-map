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
    /** What is known of the trips, by criterion. It takes the place of the footnote. */
    readonly trips?: ReadonlyMap<string, string>;
  } = {},
): HTMLElement {
  const card = element('div', 'score-card');
  const top = element('div', 'score-card-top');
  const swatch = element('span', 'legend-swatch');
  if (color !== undefined) swatch.style.background = color;
  swatch.hidden = color === undefined;
  const score = element('strong', '', describeResult(result));
  const share = topShare === null ? '' : strings.topShare(Math.max(1, Math.ceil(topShare * 100)));
  const rank = home?.rank ?? share;
  top.append(swatch, score, element('span', 'score-card-rank', rank));
  card.append(element('div', 'score-card-name', home?.name ?? place.areaName));
  if (home) card.append(element('div', 'score-card-name', home.facts));
  card.append(top);

  const rows = element('div', 'score-card-rows');
  for (const { id, value, points, rulesOut } of result.parts) {
    const criterion = criteria.find((candidate) => candidate.id === id);
    if (!criterion) continue;
    const bar = element('span', points === null ? 'score-bar is-missing' : 'score-bar');
    const fill = element('span');
    // Without points the track stays empty and dashed, unlike a bar of no length.
    fill.style.width = `${Math.round(points ?? 0)}%`;
    bar.append(fill);
    rows.append(
      element('span', 'score-card-label', criterion.brief),
      bar,
      element('span', rulesOut ? 'warning' : '', criterion.summarize(value, place)),
    );
    const footnote = trips?.get(id) ?? criterion.footnote?.(place);
    if (footnote) rows.append(element('span', 'score-card-footnote', footnote));
  }
  card.append(rows);
  for (const other of home?.others ?? []) card.append(element('div', 'score-card-other', other));
  return card;
}

function element(tag: string, className = '', text = ''): HTMLElement {
  const created = document.createElement(tag);
  created.className = className;
  created.textContent = text;
  return created;
}
