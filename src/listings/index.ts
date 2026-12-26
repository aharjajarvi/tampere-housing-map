import { Marker, type Map as MapLibreMap } from 'maplibre-gl';
import type { LonLat } from '../geo';
import type { Readout } from '../readout';
import type { AreaScore } from '../score';
import { scoreCard } from '../score/card';
import { describeParts, describeResult } from '../score/view';
import { Shelf } from '../shelf';
import { strings } from '../strings';
import { createSwitcher } from '../switcher';
import { finnishDate } from '../time';
import type { Geocoder } from './geocode';
import { etuovi } from './etuovi';
import { button, createHomesPanel, type HomeRow } from './panel';
import {
  describeHome,
  describeRank,
  groupByPosition,
  isRightOfOccupancy,
  pricePerM2,
  rankHomes,
  type RankedHome,
} from './rank';
import { oikotie } from './oikotie';
import { mergeAds, parseListings } from './store';
import { adLink, createHomesTable } from './table';
import { vuokraovi } from './vuokraovi';
import type { AdReader, Listing } from './types';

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
  let picking: string | null = null;
  /** Addresses that remain to be looked up, while that goes on. */
  let searching = 0;
  let hasSearchFailed = false;
  /** Looked up in vain during this visit. */
  const notFound = new Set<string>();
  /** Found during this visit, also for homes on other lists. */
  const found = new Map<string, Pick<Listing, 'position' | 'accuracy'>>();
  let markers: Marker[] = [];

  const switcher = createSwitcher({
    shelf: lists,
    kind: 'homeLists',
    parse: parseListings,
    start: () => [],
    onSwitch() {
      stopPicking();
      listings = lists.active.content;
      hasSearchFailed = false;
      if (!listings.some(({ id }) => id === selected)) score.showHome(null);
      panel.foldImport(listings.length > 0);
      refresh();
      showAll();
      if (listings.some(isUnsearched)) void findAddresses();
    },
  });

  const panel = createHomesPanel(score.homes, switcher.element, {
    onImport: importAds,
    onSelect: (id) => select(id, true),
    onPoint: highlight,
    onTable: () => table.open(),
    onRemoveAll() {
      if (!window.confirm(strings.confirmRemoveAll(listings.length))) return;
      stopPicking();
      change([]);
    },
    onKind: (kind) => score.setPriceKind(kind),
    onRetry: () => void findAddresses(),
    onCancelPicking() {
      stopPicking();
      refresh();
    },
  });

  const table = createHomesTable({ onSelect: (id) => select(id, true), onRemove: remove });
  document.body.append(table.element);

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
      panel.showImported(strings.importNone, false);
      return;
    }
    // What was just added should be ranked.
    const [kind] = kinds;
    const needsKind = kind && !kinds.has(score.priceKind) ? kind : null;
    const result = strings.importResult(added, known);
    panel.showImported(needsKind ? `${result} ${strings.switchedToKind[needsKind]}` : result, true);
    change(next);
    if (needsKind) score.setPriceKind(needsKind);
    void findAddresses().then(showAll);
  }

  function remove(id: string): void {
    change(listings.filter((other) => other.id !== id));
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
    const count = ranked.filter(({ rank }) => rank !== null).length;
    panel.show({
      rows: ranked.map(toRow),
      selected,
      messages: [
        ...(searching > 0 ? [strings.findingAddresses(searching)] : []),
        ...(hasSearchFailed ? [strings.addressSearchFailed] : []),
        ...(!geocoder && listings.some(({ position }) => !position)
          ? [strings.noAddressSearch]
          : []),
        ...(count === 0 && (listings.length === 0 || needsKind)
          ? []
          : [score.isWaiting ? strings.scoreWaiting : strings.homesRanked(count, listings.length)]),
        ...(listings.some(isRightOfOccupancy) ? [strings.occupancyNote] : []),
        ...(listings.length === 0 || score.hasDestinations ? [] : [strings.noDestinations]),
      ],
      needsKind,
      canRetry: hasSearchFailed,
      picking: listings.find(({ id }) => id === picking)?.address ?? null,
    });
    table.show(ranked, selected);
    showMarkers(groupByPosition(ranked));
    showSelected();
  }

  function toRow({ listing, home, rank, range }: RankedHome): HomeRow {
    const { id, address, position, accuracy } = listing;
    const status = home?.scored.result;
    return {
      id,
      rank,
      range: range && range.from !== range.to ? strings.rankRange(range.from, range.to) : null,
      address,
      facts: describeHome(listing, true),
      result:
        status?.status === 'scored'
          ? String(Math.round(status.score))
          : status
            ? describeResult(status)
            : '',
      remark: !position
        ? strings.notOnMap
        : accuracy === 'street'
          ? strings.streetOnly
          : !home && !score.isWaiting && listing.kind === score.priceKind
            ? strings.outsideHomes
            : null,
    };
  }

  function showMarkers(groups: readonly (readonly RankedHome[])[]): void {
    for (const marker of markers) marker.remove();
    readout.hide();
    markers = groups.flatMap((group, index) => {
      const [best] = group;
      const position = best?.listing.position;
      if (!best || !position) return [];
      const element = document.createElement('div');
      element.className = 'home-marker';
      element.classList.toggle('is-top', best.rank !== null && best.rank <= TOP_COUNT);
      element.classList.toggle('is-street', best.listing.accuracy === 'street');
      element.dataset.ids = group.map(({ listing }) => listing.id).join(' ');
      element.textContent = `${best.rank ?? '–'}${group.length > 1 ? '+' : ''}`;
      // The best lie on top.
      element.style.zIndex = String(groups.length - index);
      element.addEventListener('click', (event) => {
        // While picking, the map wants to know about the click.
        if (picking !== null) return;
        event.stopPropagation();
        const next = group.findIndex(({ listing }) => listing.id === selected) + 1;
        select((group[next] ?? best).listing.id, false);
      });
      return [new Marker({ element }).setLngLat(position).addTo(map)];
    });
    highlight(selected);
  }

  function highlight(id: string | null): void {
    for (const marker of markers) {
      const element = marker.getElement();
      const isIt = (element.dataset.ids ?? '').split(' ').includes(id ?? selected ?? '');
      element.classList.toggle('is-selected', isIt);
    }
  }

  const deselect = () => {
    selected = null;
    if (score.isOpen) refresh();
  };

  function select(id: string, isFromList: boolean): void {
    selected = id;
    refresh();
    const position = listings.find((listing) => listing.id === id)?.position;
    if (!isFromList) panel.scrollTo(id);
    else if (position) score.flyTo(position);
  }

  function showSelected(): void {
    const found = ranked.find(({ listing }) => listing.id === selected);
    if (!found) return;
    const { listing, home } = found;
    const rank = describeRank(found);
    const { id, address, url, position, accuracy } = listing;
    const result = home ? describeResult(home.scored.result) : strings.scoreIncomplete;
    const actions: HTMLElement[] = [];
    if (url !== null) actions.push(adLink(url));
    actions.push(
      button(position ? strings.moveOnMap : strings.setOnMap, () => startPicking(id)),
      button(strings.removeHome, () => remove(id)),
    );
    const note = !position
      ? strings.notOnMapNote
      : accuracy === 'street'
        ? strings.streetOnlyNote
        : null;
    score.showHome(
      {
        title: address,
        facts: [describeHome(listing), ...(note === null ? [] : [note])].join('. '),
        result:
          rank === null ? result : `${result}, ${strings.homeRank(rank, countRanked(ranked))}`,
        parts: home ? describeParts(home.scored, home.criteria) : [],
        actions,
      },
      deselect,
    );
  }

  function startPicking(id: string): void {
    picking = id;
    score.pick((position: LonLat) => {
      picking = null;
      update(id, { position, accuracy: 'user' });
    });
    refresh();
  }

  function stopPicking(): void {
    if (picking === null) return;
    picking = null;
    score.pick(null);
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
        name: listing.address,
        facts: describeHome(listing),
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
    );
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || picking === null) return;
    stopPicking();
    refresh();
  });

  if (listings.length > 0) {
    score.showTab('homes');
    panel.foldImport(true);
  }
  score.onChange(refresh);
  refresh();
  // The engine may have been off when the homes were imported.
  if (listings.some(isUnsearched)) void findAddresses();
}

function countRanked(homes: readonly RankedHome[]): number {
  return homes.filter(({ rank }) => rank !== null).length;
}
