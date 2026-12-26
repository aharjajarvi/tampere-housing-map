import { version } from '../package.json';
import { attributions } from './attributions';
import { services } from './config';
import { button, dialog, element, note } from './dom';
import type { SourceInfo } from './score/sources';
import { strings } from './strings';
import { formatDate } from './time';

interface Options {
  /** Last day of the timetables; null when they could not be loaded. */
  readonly validTo: string | null;
  /** Whether the timetable's public transport comes from the hosted service. */
  readonly isHosted: boolean;
  /** In the package, the engine knows only the region's streets (spec section 6.9). */
  readonly isPackage: boolean;
}

/** The button in the left panel, and the box it opens: version, sources and credits. */
export function renderAbout(
  container: HTMLElement,
  { validTo, isHosted, isPackage }: Options,
): { showSources(list: readonly SourceInfo[]): void } {
  const { box } = dialog(strings.about, 'small-dialog about', strings.close);

  const sourceTitle = element('h3', '', strings.dataTitle);
  const summary = element('p');
  const sources = element('dl', 'sources');
  sourceTitle.hidden = summary.hidden = sources.hidden = true;

  const { ownRouting, transitous, ...others } = attributions;
  const credits = element('ul');
  credits.append(
    ...[others.baseMap, isHosted ? transitous : ownRouting, ...Object.values(others)]
      .filter((credit, i, all) => all.indexOf(credit) === i)
      .map((html) => {
        const item = element('li');
        // Our own text, from `config.ts`.
        item.innerHTML = html;
        return item;
      }),
  );

  box.append(
    element('p', 'version', element('strong', '', strings.appTitle), ` ${version}`),
    ...(validTo === null ? [] : [element('p', '', strings.timetablesUntil(formatDate(validTo)))]),
    ...(isPackage ? [note(strings.regionOnly)] : []),
    sourceTitle,
    summary,
    sources,
    element('details', 'credits', element('summary', '', strings.credits), credits),
    element(
      'p',
      'links',
      element('a', '', strings.sourceCode),
      ' · ',
      element('a', '', strings.releases),
    ),
  );
  const [code, releases] = box.querySelectorAll<HTMLAnchorElement>('.links a');
  if (code) code.href = services.repository;
  if (releases) releases.href = `${services.repository}/releases`;
  // So that the map stays as it is.
  for (const link of box.querySelectorAll('a')) {
    link.target = '_blank';
    link.rel = 'noopener';
  }

  container.replaceChildren(
    button(strings.about, () => box.showModal()),
    box,
  );

  return {
    showSources(list) {
      sourceTitle.hidden = summary.hidden = sources.hidden = false;
      const isFailing = list.some((source) => source.isFailing);
      summary.className = isFailing ? 'warning' : '';
      summary.textContent = strings.sourceSummary(isFailing, list[0]?.place === 'online');
      sources.replaceChildren(...list.flatMap(sourceRow));
    },
  };
}

function sourceRow({ what, place, detail, isFailing }: SourceInfo): HTMLElement[] {
  const badge = element(
    'span',
    `badge badge-${isFailing ? 'failing' : place}`,
    isFailing ? strings.sourceFailing : strings.sourcePlaces[place],
  );
  return [element('dt', '', what, badge), element('dd', '', detail)];
}
