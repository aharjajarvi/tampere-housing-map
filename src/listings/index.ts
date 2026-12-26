import { Marker, type Map as MapLibreMap } from 'maplibre-gl';
import type { Coverage } from '../coverage';
import { button, element } from '../dom';
import type { LonLat } from '../geo';
import type { Readout } from '../readout';
import type { AreaScore } from '../score';
import { scoreCard } from '../score/card';
import { describeResult } from '../score/view';
import { Shelf } from '../shelf';
import { strings } from '../strings';
import { createSwitcher } from '../switcher';
import { finnishDate } from '../time';
import { createAddDialog } from './addDialog';
import type { Geocoder } from './geocode';
import { decodeText, localCsvStyle, mergeCsv, readCsv, toCsv } from './csvFile';
import { createHomeEditor, type HomeEditor } from './editor';
import { etuovi } from './etuovi';
import { applyChange, type Change } from './fields';
import { applyFilter, noFilter, type HomeFilter } from './filters';
import { saveFile } from '../saveFile';
import { createHomesPanel, type HomeRow } from './panel';
import {
  describeHome,
  describePrice,
  describeRank,
  groupByPosition,
  isRightOfOccupancy,
  pricePerM2,
  rankHomes,
  type RankedHome,
} from './rank';
import { oikotie } from './oikotie';
import { describeReach, reachFrom } from './reach';
import { revert } from './revert';
import { isSameHome, mergeAds, parseListings } from './store';
import { createHomesTable } from './table';
import { vuokraovi } from './vuokraovi';
import type { AdReader, Listing } from './types';
import { createVerdict, type VerdictControls } from './verdict';

/** Ways of reading what the user pastes. Text from several sites can be pasted at once. */
const readers: readonly AdReader[] = [vuokraovi, oikotie, etuovi];
/** Markers of the best homes stand out. */
const TOP_COUNT = 10;

/** Homes the user has collected, ranked by the area score while its panel is open. */
export function addListings(
  map: MapLibreMap,
  readout: Readout,
  score: AreaScore,
  /** Null when addresses would have to be sent to someone else. */
  geocoder: Geocoder | null,
  /** Travel times from the place chosen on the map, for the filter. */
  coverage: Coverage,
): void {
  const lists = new Shelf<readonly Listing[]>({
    storage: localStorage,
    key: 'home-lists',
    formerKey: 'listings',
    parse: parseListings,
    firstName: strings.switchers.homeLists.firstName,
    empty: () => [],
  });
  let listings = lists.active.content;
  let ranked: readonly RankedHome[] = [];
  let selected: string | null = null;
  /** For the visit only, so that no home stays hidden unnoticed. */
  let filter = noFilter;
  /** Of the selected home. The same home can be on two lists, with a note on each. */
  let verdict: { readonly key: string; readonly controls: VerdictControls } | null = null;
  /** Of the selected home, while its facts are fields. */
  let editing: { readonly id: string; readonly editor: HomeEditor } | null = null;
  /** Of the selected home, drawn anew whenever its scores change. */
  let editButton: HTMLElement | null = null;
  /** The home that the next click on the map moves. */
  let picking: string | null = null;
  /** Addresses that remain to be looked up, while that goes on. */
  let searching = 0;
  let hasSearchFailed = false;
  /** Looked up in vain during this visit. */
  const notFound = new Set<string>();
  /** Found during this visit, also for homes on other lists. */
  const found = new Map<string, Pick<Listing, 'position' | 'accuracy'>>();
  let markers: Marker[] = [];
  /** Homes that pass the filter, in the order of the list. */
  let visible: readonly string[] = [];

  const switcher = createSwitcher({
    shelf: lists,
    kind: 'homeLists',
    parse: parseListings,
    start: () => [],
    onSwitch() {
      stopPicking();
      score.undo.clear();
      listings = lists.active.content;
      hasSearchFailed = false;
      if (!listings.some(({ id }) => id === selected)) score.showHome(null);
      refresh();
      table.sort();
      showAll();
      if (listings.some(isUnsearched)) void findAddresses();
    },
  });

  const panel = createHomesPanel(score.homes, switcher.createChoice(), {
    onAdd: () => addDialog.open(),
    onSelect: (id) => select(id, true),
    onPoint: highlight,
    onTable: openTable,
    onFilter: setFilter,
    onKind: (kind) => score.setPriceKind(kind),
    onRetry: () => void findAddresses(),
  });
  score.homes.prepend(switcher.warning);

  const table = createHomesTable(switcher.createChoice(), {
    onSelect: (id) => select(id, true),
    onChange: editHome,
    onAdd: addHome,
    onRemove: removeHome,
    onRemoveAll() {
      if (!window.confirm(strings.confirmRemoveAll(listings.length))) return;
      changeWithUndo([], strings.allRemoved);
    },
    onPaste: () => addDialog.open(),
    onExport() {
      const { name } = lists.active;
      const text = toCsv(listings, localCsvStyle());
      saveFile(`${name} ${finnishDate()}.csv`, text, 'text/csv;charset=utf-8');
    },
    onFilter: setFilter,
    onOpen: () => score.undo.hold(table.messages),
    onClose: () => score.undo.hold(null),
  });
  const addDialog = createAddDialog({
    onPaste: importAds,
    onFile: (file) => void importCsv(file),
    onType() {
      openTable();
      table.add();
    },
  });
  document.body.append(table.element, addDialog.element, switcher.dialog);

  function openTable(): void {
    stopPicking();
    // Notes are saved without drawing anything anew.
    refresh();
    table.open();
  }

  /** A home that is on the list already is not added again, but returned. */
  function addHome(home: Listing): Listing | null {
    const same = listings.find((listing) => isSameHome(listing, home));
    if (same) return same;
    change([...listings, home]);
    void findAddresses();
    return null;
  }

  function editHome(id: string, next: Change): void {
    // Its note or address may be in the controls.
    if ('note' in next || 'address' in next) verdict = null;
    const { address = '' } = listings.find((listing) => listing.id === id) ?? {};
    changeWithUndo(
      listings.map((listing) => (listing.id === id ? applyChange(listing, next) : listing)),
      strings.wasChanged(next.address ?? address),
    );
    if ('address' in next) void findAddresses();
  }

  function removeHome(id: string): void {
    const { address = '' } = listings.find((listing) => listing.id === id) ?? {};
    changeWithUndo(
      listings.filter((other) => other.id !== id),
      strings.wasRemoved(address),
    );
  }

  /** Saves the change, and offers to take it back without what is changed after it. */
  function changeWithUndo(
    next: readonly Listing[],
    text: string,
    onUndo: () => void = () => undefined,
  ): void {
    const before = listings;
    change(next);
    score.undo.offer(text, () => {
      verdict = null;
      onUndo();
      change(revert(before, next, listings));
      if (listings.some(isUnsearched)) void findAddresses();
    });
  }

  function setFilter(next: HomeFilter): void {
    filter = next;
    refresh();
  }

  function importAds(text: string, html: string): void {
    const today = finnishDate();
    let next = listings;
    let added = 0;
    let known = 0;
    const kinds = new Set<Listing['kind']>();
    for (const reader of readers) {
      const ads = reader.read(text, html);
      for (const { kind } of ads) kinds.add(kind);
      const merged = mergeAds(next, ads, { source: reader.id, today });
      next = merged.listings;
      added += merged.added;
      known += merged.known;
    }
    if (added + known === 0) {
      addDialog.showResult(strings.importNone, false);
      return;
    }
    finishImport(next, kinds, added, strings.importResult(added, known));
  }

  async function importCsv(file: File): Promise<void> {
    let text: string;
    try {
      text = decodeText(await file.arrayBuffer());
    } catch (error) {
      console.error(error);
      addDialog.showResult(strings.csvFailed, false);
      return;
    }
    const content = readCsv(text);
    if (!content || content.homes.length === 0) {
      addDialog.showResult(strings.csvNone, false);
      return;
    }
    const { homes, skipped, unread } = content;
    const options = { today: finnishDate(), kind: score.priceKind };
    let merged = mergeCsv(listings, homes, options);
    if (merged.verdicts > 0 && !window.confirm(strings.csvVerdicts(merged.verdicts)))
      merged = mergeCsv(listings, homes, { ...options, keepVerdicts: true });
    const kinds = new Set(homes.map(({ details }) => details.kind ?? options.kind));
    const { added, updated, same } = merged;
    // The note of the selected home may have changed.
    verdict = null;
    const result = strings.csvResult({ added, updated, same, skipped, unread });
    finishImport(merged.listings, kinds, added, result);
  }

  function finishImport(
    next: readonly Listing[],
    kinds: ReadonlySet<Listing['kind']>,
    added: number,
    result: string,
  ): void {
    // What was just added should be ranked.
    const [kind] = kinds;
    const needsKind = kind && !kinds.has(score.priceKind) ? kind : null;
    const text = needsKind ? `${result} ${strings.switchedToKind[needsKind]}` : result;
    addDialog.showResult(text, true);
    // New homes have no rating yet, and should be seen.
    if (added > 0) filter = noFilter;
    const bringBackKind = score.keepPriceKind();
    changeWithUndo(next, text, needsKind ? bringBackKind : undefined);
    if (needsKind) score.setPriceKind(needsKind);
    score.showTab('homes');
    table.sort();
    void findAddresses().then(showAll);
  }

  function change(next: readonly Listing[]): void {
    listings = next;
    lists.save(listings);
    switcher.refresh();
    if (!listings.some(({ id }) => id === selected)) score.showHome(null);
    refresh();
  }

  function update(id: string, next: Partial<Listing>): void {
    change(listings.map((listing) => (listing.id === id ? { ...listing, ...next } : listing)));
  }

  /**
   * Draws nothing anew: a click right after typing would land on a button that is gone, and
   * nothing but the note itself shows the note.
   */
  function saveNote(id: string, note: string): void {
    listings = listings.map((listing) => (listing.id === id ? { ...listing, note } : listing));
    lists.save(listings);
    switcher.refresh();
  }

  /** One address at a time; homes appear on the map together at the end. */
  async function findAddresses(): Promise<void> {
    if (!geocoder || searching > 0) return;
    const waiting = new Set(
      listings
        .filter(({ position, address }) => !position && !notFound.has(address))
        .map(({ address }) => address),
    );
    hasSearchFailed = false;
    searching = waiting.size;
    refresh();
    try {
      for (const address of waiting) {
        const place = found.get(address) ?? (await geocoder.find(address));
        if (place) found.set(address, place);
        else notFound.add(address);
        searching--;
      }
    } catch (error) {
      console.error(error);
      hasSearchFailed = true;
    }
    searching = 0;
    change(
      listings.map((listing) =>
        // It may have been set by hand meanwhile.
        listing.position ? listing : { ...listing, ...found.get(listing.address) },
      ),
    );
    // Homes imported during the search.
    if (!hasSearchFailed && listings.some(isUnsearched)) await findAddresses();
  }

  function showAll(): void {
    if (score.isOpen) score.fitTo(listings.flatMap(({ position }) => (position ? [position] : [])));
  }

  const isUnsearched = ({ position, address }: Listing) => !position && !notFound.has(address);

  function refresh(): void {
    if (!score.isOpen) {
      stopPicking();
      showMarkers([]);
      return;
    }
    const needsKind = listings.find(({ kind }) => kind !== score.priceKind)?.kind ?? null;
    ranked = rankHomes(listings, (listing) => {
      const { position, kind } = listing;
      // Limits for buying say nothing of a rent.
      if (!position || kind !== score.priceKind) return null;
      return score.scoreHome(position, { kind, perM2: pricePerM2(listing), rooms: listing.rooms });
    });
    const count = countRanked(ranked);
    const reachOf = reachFrom(coverage);
    const reach = reachOf && { of: reachOf, maxSeconds: coverage.settings.maxMinutes * 60 };
    let unsure = 0;
    const shown = ranked.filter(({ listing }) => {
      const { isShown, isUnsure } = applyFilter(listing, filter, reach);
      if (isUnsure) unsure++;
      return isShown;
    });
    const filterView = {
      filter,
      kind: score.priceKind,
      reach: { text: describeReach(coverage), canUse: reach !== null },
      result: [
        strings.homesShown(shown.length, listings.length),
        ...(unsure > 0 ? [strings.homesUnsure(unsure)] : []),
      ].join(' '),
    };
    score.showHomeCount(listings.length);
    panel.show({
      rows: shown.map(toRow),
      hasHomes: listings.length > 0,
      hasLists: lists.items.length > 1,
      filter: filterView,
      selected,
      messages: [
        ...(searching > 0 ? [strings.findingAddresses(searching)] : []),
        ...(hasSearchFailed ? [strings.addressSearchFailed] : []),
        ...(!geocoder && listings.some(({ position }) => !position)
          ? [strings.noAddressSearch]
          : []),
        ...(count === listings.length || (count === 0 && needsKind)
          ? []
          : [score.isWaiting ? strings.scoreWaiting : strings.homesRanked(count, listings.length)]),
        ...(listings.some(isRightOfOccupancy) ? [strings.occupancyNote] : []),
      ],
      needsKind,
      canRetry: hasSearchFailed,
    });
    visible = shown.map(({ listing }) => listing.id);
    table.show({
      homes: ranked,
      shown: new Set(visible),
      filter: filterView,
      selected,
      kind: score.priceKind,
      reachOf,
      colorOf: ({ home }) => (home ? score.colorOf(home) : undefined),
      remarkOf: describeRemark,
    });
    showMarkers(groupByPosition(shown));
    showSelected();
  }

  function toRow(ranked: RankedHome): HomeRow {
    const { listing, home, rank } = ranked;
    const { id, address, rating } = listing;
    const status = home?.scored.result;
    const trip = home && score.firstTrip(home.scored, home.criteria);
    return {
      id,
      rank,
      address,
      facts: [describePrice(listing), ...(trip === null ? [] : [trip])].join(' · '),
      result:
        status?.status === 'scored'
          ? String(Math.round(status.score))
          : status
            ? describeResult(status)
            : '',
      color: home ? score.colorOf(home) : undefined,
      rating,
      remark: describeRemark(ranked),
    };
  }

  /** What is missing or not exact. */
  function describeRemark({ listing, home }: RankedHome): string | null {
    const { position, accuracy, kind } = listing;
    if (!position)
      return searching > 0 && isUnsearched(listing) ? strings.lookingUp : strings.notOnMap;
    if (accuracy === 'street') return strings.streetOnly;
    const isScored = home !== null || score.isWaiting || kind !== score.priceKind;
    return isScored ? null : strings.outsideHomes;
  }

  function showMarkers(groups: readonly (readonly RankedHome[])[]): void {
    for (const marker of markers) marker.remove();
    readout.hide();
    markers = groups.flatMap((group, index) => {
      const [best] = group;
      const position = best?.listing.position;
      if (!best || !position) return [];
      const dot = element('div', 'home-marker');
      dot.classList.toggle('is-top', best.rank !== null && best.rank <= TOP_COUNT);
      dot.classList.toggle('is-street', best.listing.accuracy === 'street');
      dot.classList.toggle('is-out', best.listing.rating === 'no');
      dot.dataset.ids = group.map(({ listing }) => listing.id).join(' ');
      dot.textContent = `${best.rank ?? '–'}${group.length > 1 ? '+' : ''}`;
      // The best lie on top.
      dot.style.zIndex = String(groups.length - index);
      dot.addEventListener('mouseenter', () => score.previewTrips(position));
      dot.addEventListener('mouseleave', () => score.previewTrips(null));
      dot.addEventListener('click', (event) => {
        // While picking, the map wants to know about the click.
        if (map.getCanvasContainer().classList.contains('picking')) return;
        event.stopPropagation();
        const next = group.findIndex(({ listing }) => listing.id === selected) + 1;
        select((group[next] ?? best).listing.id, false);
      });
      return [new Marker({ element: dot }).setLngLat(position).addTo(map)];
    });
    highlight(selected);
  }

  function highlight(id: string | null): void {
    for (const marker of markers) {
      const dot = marker.getElement();
      const isIt = (dot.dataset.ids ?? '').split(' ').includes(id ?? selected ?? '');
      dot.classList.toggle('is-selected', isIt);
    }
  }

  const deselect = () => {
    selected = null;
    editing = null;
    if (score.isOpen) refresh();
  };

  function select(id: string, isFromList: boolean): void {
    if (editing?.id !== id) editing = null;
    selected = id;
    refresh();
    const position = listings.find((listing) => listing.id === id)?.position;
    if (isFromList && position) score.flyTo(position);
  }

  function edit(listing: Listing): void {
    const { id } = listing;
    stopPicking();
    const editor = createHomeEditor(listing, {
      onChange: (next) => editHome(id, next),
      onDone() {
        editing = null;
        refresh();
        editButton?.focus();
      },
    });
    editing = { id, editor };
    refresh();
    editor.element.querySelector<HTMLElement>('input')?.focus();
  }

  function controlsOf(listing: Listing): HTMLElement {
    const { id } = listing;
    if (editing?.id === id) {
      editing.editor.show(listing);
      return editing.editor.element;
    }
    const key = `${lists.active.id} ${id}`;
    if (verdict?.key !== key) {
      const controls = createVerdict(listing, {
        onRating: (rating) => update(id, { rating }),
        onNote: (text) => saveNote(id, text),
      });
      verdict = { key, controls };
    }
    verdict.controls.show(listing.rating);
    return verdict.controls.element;
  }

  function showSelected(): void {
    const found = ranked.find(({ listing }) => listing.id === selected);
    if (!found) return;
    const { listing, home, range } = found;
    const rank = describeRank(found);
    const { id, address, url, position, accuracy } = listing;
    const reach = reachFrom(coverage)?.(listing);
    const at = visible.indexOf(id);
    const note = !position
      ? strings.notOnMapNote
      : accuracy === 'street'
        ? strings.streetOnlyNote
        : null;
    editButton = button(strings.editHome, () => {
      const current = listings.find((other) => other.id === id);
      if (current) edit(current);
    });
    score.showHome(
      {
        key: id,
        title: address,
        ...(position ? { position } : {}),
        facts: [
          describeHome(listing),
          ...(reach ? [strings.reachFact(reach.text, coverage.placeCount)] : []),
          ...(note === null ? [] : [note]),
        ].join('. '),
        scored: home?.scored ?? null,
        criteria: home?.criteria ?? [],
        color: home ? score.colorOf(home) : undefined,
        ...(home
          ? {}
          : {
              problem:
                position && score.isWaiting
                  ? strings.scoreWaiting
                  : listing.kind === score.priceKind
                    ? strings.noScore
                    : strings.homesNeedKind[listing.kind],
            }),
        ...(rank === null
          ? {}
          : {
              standing: {
                text: strings.homeRank(rank, countRanked(ranked)),
                note: range && range.from !== range.to ? strings.rankRangeNote : null,
              },
            }),
        ...(at < 0
          ? {}
          : {
              step: {
                at: at + 1,
                of: visible.length,
                go(by) {
                  const next = visible[(at + by + visible.length) % visible.length];
                  if (next !== undefined) select(next, true);
                },
              },
            }),
        controls: controlsOf(listing),
        isEditing: editing?.id === id,
        actions: [
          editButton,
          ...(url === null ? [] : [adLink(url)]),
          button(position ? strings.moveOnMap : strings.setOnMap, () => startPicking(id)),
          button(strings.remove, () => removeHome(id)),
        ],
      },
      deselect,
    );
  }

  function startPicking(id: string): void {
    const { address = '' } = listings.find((listing) => listing.id === id) ?? {};
    picking = id;
    score.pick(strings.clickHome(address), (position: LonLat) => {
      picking = null;
      editHome(id, { position, accuracy: 'user' });
    });
  }

  function stopPicking(): void {
    if (picking === null) return;
    picking = null;
    score.stopPicking();
  }

  readout.addExclusive(({ originalEvent: { target } }) => {
    if (!score.isOpen || !(target instanceof Element)) return null;
    const marker = target.closest<HTMLElement>('.home-marker');
    const ids = (marker?.dataset.ids ?? '').split(' ');
    const homes = ranked.filter(({ listing }) => ids.includes(listing.id));
    // The selected one of several at the same address, or the best.
    const shown = homes.find(({ listing }) => listing.id === selected) ?? homes[0];
    if (!shown) return null;
    const { listing, home } = shown;
    const rank = describeRank(shown);
    if (!home) return `${listing.address}\n${describeHome(listing, true)}`;
    return scoreCard(
      home.scored,
      home.criteria,
      { color: score.colorOf(home), topShare: null },
      {
        trips: score.tripNotes(listing.position ?? home.scored.place.position),
        home: {
          name: listing.address,
          facts: [
            describeHome(listing),
            ...(listing.rating === null ? [] : [strings.rated[listing.rating]]),
          ].join(' · '),
          rank: rank === null ? '' : strings.homeRank(rank, countRanked(ranked)),
          others: homes
            .filter((other) => other !== shown)
            .map((other) =>
              strings.homeLine(
                other.rank === null ? '' : strings.rankPrefix(other.rank),
                describeHome(other.listing, true),
              ),
            ),
        },
      },
    );
  });
  if (listings.length > 0) score.showTab('homes');
  score.onChange(refresh);
  coverage.onChange(() => {
    if (score.isOpen) refresh();
  });
  refresh();
  // The engine may have been off when the homes were imported.
  if (listings.some(isUnsearched)) void findAddresses();
}

function adLink(url: string): HTMLAnchorElement {
  const link = element('a', '', strings.openAd);
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  return link;
}

function countRanked(homes: readonly RankedHome[]): number {
  return homes.filter(({ rank }) => rank !== null).length;
}
