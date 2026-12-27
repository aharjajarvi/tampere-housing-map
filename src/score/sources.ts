import { baseMap } from '../config';
import type { PriceTable } from '../prices/types';
import type { RoutingServer } from '../routing/create';
import { strings } from '../strings';
import { finnishDate, formatDate } from '../time';
import type { TransitMeta } from '../transit/types';
import { priceYears } from './price';
import type { PriceKind } from './settings';

/** When datasets were downloaded, by their name in data/processed/manifest.json. */
export type Fetched = Readonly<Record<string, { readonly fetchedAt: string } | undefined>>;

/** Where something the score uses comes from. */
export interface SourceInfo {
  readonly what: string;
  /** Whether using it sends requests over the internet. */
  readonly place: 'local' | 'online' | 'none';
  readonly detail: string;
  readonly isFailing?: boolean;
}

interface Used {
  readonly server: RoutingServer;
  /** Null when car times are not set up. */
  readonly carServer: RoutingServer | null;
  readonly isFailing: boolean;
  readonly isCarFailing: boolean;
  readonly feed: TransitMeta;
  readonly fetched: Fetched;
  readonly priceKind: PriceKind;
  readonly priceTable: PriceTable;
}

export function listSources(used: Used): SourceInfo[] {
  const { server, carServer, feed, fetched, priceTable } = used;
  const downloaded = (dataset: string) => {
    const at = fetched[dataset]?.fetchedAt;
    return at === undefined ? '' : strings.downloadedOn(formatDate(finnishDate(new Date(at))));
  };
  const { from, to } = priceYears(priceTable);
  return [
    {
      what: strings.sourceTransit,
      ...routing(server),
      isFailing: used.isFailing,
    },
    carServer
      ? {
          what: strings.sourceCar,
          ...routing(carServer),
          detail: strings.sourceOwnCarEngine(carServer.host),
          isFailing: used.isCarFailing,
        }
      : { what: strings.sourceCar, place: 'none', detail: strings.carUnavailable },
    {
      what: strings.sourceLines,
      place: 'local',
      detail: strings.sourceLinesDetail(
        formatDate(feed.validFrom),
        formatDate(feed.validTo),
        downloaded('transit'),
      ),
    },
    {
      what: used.priceKind === 'sale' ? strings.sourceSale : strings.sourceRent,
      place: 'local',
      detail: strings.sourcePriceDetail(from, to, downloaded('prices')),
    },
    {
      what: strings.sourceNature,
      place: 'local',
      detail: strings.sourceNatureDetail(downloaded('score')),
    },
    {
      what: strings.sourceShops,
      place: 'local',
      detail: strings.sourceShopsDetail(downloaded('services')),
    },
    {
      what: strings.sourceSports,
      place: 'local',
      detail: strings.sourceSportsDetail(downloaded('sports')),
    },
    {
      what: strings.sourceBaseMap,
      place: 'online',
      detail: strings.sourceBaseMapDetail(new URL(baseMap.styleUrl).host),
    },
    { what: strings.sourceNatureMaps, place: 'online', detail: strings.sourceNatureMapsDetail },
  ];
}

function routing({ host, place }: RoutingServer): Pick<SourceInfo, 'place' | 'detail'> {
  return {
    place: place === 'this-computer' ? 'local' : 'online',
    detail: place === 'hosted' ? strings.sourceHosted(host) : strings.sourceOwnEngine(host),
  };
}
