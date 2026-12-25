import { readFile } from 'node:fs/promises';
import { attributions, services, studyArea } from '../../src/config';
import type { Dataset } from '../dataset';
import { downloadIfChanged, readDownloadMeta } from '../download';
import { writeProcessed } from '../output';
import type { BuildingType, DwellingType, PriceTable, RentTables } from '../../src/prices/types';
import {
  buildAreaOf,
  buildPostalAreas,
  buildPriceTable,
  type ClassificationItem,
  type JsonStat,
  type PostalAreaSourceCollection,
  type TableCodes,
} from './convert';

// Most of these servers cannot say whether the data changed.
const KEEP = { keepForDays: 7 };

const areasFile = 'data/raw/postal_areas.json';
const areasUrl = `${services.paavoWfsUrl}?${new URLSearchParams({
  service: 'WFS',
  version: '2.0.0',
  request: 'GetFeature',
  typeNames: 'postialue:pno_2026',
  outputFormat: 'application/json',
  srsName: 'EPSG:4326',
  cql_filter: `kunta IN (${studyArea.municipalities.map(({ code }) => `'${code}'`).join(',')})`,
})}`;

/** A Statistics Finland table, and what is used of it. */
interface Table<Type extends string = DwellingType> {
  readonly name: string;
  readonly url: string;
  readonly codes: TableCodes<Type>;
}

const sale: Table = {
  name: 'sale_prices',
  url: `${services.statFinApiUrl}/StatFin/ashi/13mu.px`,
  codes: {
    period: 'timeperiod_y',
    area: 'postinumeroalue_4_20220101',
    type: 'talotyyppi_6_20131021',
    types: { flat1: '1', flat2: '2', flat3: '3', terraced: '5' },
    contents: 'contentscode',
    price: 'keskihinta_aritm_nw',
    count: 'lkm_julk20',
  },
};

/** For estimating prices that are withheld in small areas. */
const municipalSale: Table<BuildingType> = {
  name: 'municipal_sale_prices',
  url: `${services.statFinApiUrl}/StatFin/ashi/13mx.px`,
  codes: {
    period: 'timeperiod_y',
    area: 'kunta_1_20150101',
    type: 'talotyyppi_5_20111209',
    types: { flats: '3', terraced: '1' },
    contents: 'contentscode',
    price: 'keskihinta_aritm_nw',
    count: 'lkm_julk20',
  },
};

/** Rents without subsidy, as those are what is on offer to anyone. */
const rent: Table = {
  name: 'rents',
  url: `${services.statFinApiUrl}/StatFin/asvu/15fa.px`,
  codes: {
    period: 'timeperiod_q',
    area: 'alue_44_20260101',
    type: 'huoneluku_5_20260101',
    types: { flat1: '1', flat2: '2', flat3: '3' },
    contents: 'contentscode',
    price: 'asvu_keskineliovuokra',
    count: 'asvu_keskineliovuokra_lkm',
    fixed: { rahoitus_2_20260101: '1' },
  },
};
const rentAreaIds = ['837_1', '837_2', '837_3'];
const rentAreasFile = 'data/raw/rent_areas.json';
const rentAreasUrl =
  `${services.statFinClassificationUrl}/${rent.codes.area}/classificationItems` +
  '?content=data&meta=max&lang=fi&format=json';

/** Ended with 2025Q4. The table holds only rents without subsidy. */
const archivedRent: Table = {
  name: 'archived_rents',
  url: `${services.statFinApiUrl}/StatFin_Passiivi/asvu/statfinpas_asvu_pxt_13eb_2025q4.px`,
  codes: {
    period: 'Vuosineljännes',
    area: 'Postinumero',
    type: 'Huoneluku',
    types: { flat1: '01', flat2: '02', flat3: '03' },
    contents: 'Tiedot',
    price: 'keskivuokra',
    count: 'lkm_ptno',
  },
};

const rawFile = ({ name }: { name: string }) => `data/raw/${name}.json`;

export const prices: Dataset = {
  id: 'prices',
  async fetch() {
    await download(areasUrl, areasFile);
    const { features } = await readJson<PostalAreaSourceCollection>(areasFile);
    const postalCodes = features.map(({ properties }) => properties.posti_alue);
    await fetchPostalTable(sale, postalCodes);
    await fetchPostalTable(archivedRent, postalCodes);
    await fetchTable(
      municipalSale,
      studyArea.municipalities.map(({ code }) => code),
    );
    await fetchTable(rent, rentAreaIds);
    await download(rentAreasUrl, rentAreasFile);
  },
  async build() {
    const source = await readJson<PostalAreaSourceCollection>(areasFile);
    const areas = buildPostalAreas(source, studyArea.municipalities);
    const salePrices = await buildTable(sale);
    const municipal = await buildTable(municipalSale);
    const rentAreas = await readJson<ClassificationItem[]>(rentAreasFile);
    const rents: RentTables = {
      current: { ...(await buildTable(rent)), areaOf: buildAreaOf(rentAreas, rentAreaIds) },
      archived: await buildTable(archivedRent),
    };
    await writeProcessed('prices/postal-areas.geojson', areas);
    await writeProcessed('prices/sale.json', salePrices);
    await writeProcessed('prices/municipal-sale.json', {
      ...municipal,
      // By name, as in the postal areas.
      areas: Object.fromEntries(
        studyArea.municipalities.map(({ code, name }) => [name, municipal.areas[code]]),
      ),
    });
    await writeProcessed('prices/rent.json', rents);
    console.log(
      `  built ${areas.features.length} postal areas, ` +
        `${Object.keys(salePrices.areas).length} of them in the sale prices, ` +
        `${Object.keys(rents.current.areaOf ?? {}).length} in the current rents, ` +
        `${Object.keys(rents.archived.areas).length} in the archived rents`,
    );
    const { fetchedAt } = await readDownloadMeta(rawFile(sale));
    return {
      files: [
        'prices/postal-areas.geojson',
        'prices/sale.json',
        'prices/municipal-sale.json',
        'prices/rent.json',
      ],
      sourceUrl: sale.url,
      fetchedAt,
      attribution: attributions.statFin,
    };
  },
};

/** Requests the postal codes that the table has; it rejects a request for others. */
async function fetchPostalTable(table: Table, postalCodes: readonly string[]): Promise<void> {
  const metadataFile = `data/raw/${table.name}_metadata.json`;
  await download(table.url, metadataFile);
  const { variables } = await readJson<{
    variables: readonly { readonly code: string; readonly values: readonly string[] }[];
  }>(metadataFile);
  const available = new Set(variables.find(({ code }) => code === table.codes.area)?.values);
  const values = postalCodes.filter((code) => available.has(code)).sort();
  if (values.length === 0) throw new Error(`${table.url} has none of the postal codes`);
  await fetchTable(table, values);
}

async function fetchTable<Type extends string>(
  table: Table<Type>,
  areaIds: readonly string[],
): Promise<void> {
  const { area, contents, price, count, fixed = {} } = table.codes;
  const select = (code: string, values: readonly string[]) => ({
    code,
    selection: { filter: 'item', values },
  });
  await download(
    table.url,
    rawFile(table),
    JSON.stringify({
      query: [
        select(area, areaIds),
        select(contents, [price, count]),
        ...Object.entries(fixed).map(([code, value]) => select(code, [value])),
      ],
      response: { format: 'json-stat2' },
    }),
  );
}

async function buildTable<Type extends string>(table: Table<Type>): Promise<PriceTable<Type>> {
  return buildPriceTable(await readJson<JsonStat>(rawFile(table)), table.codes);
}

async function download(url: string, file: string, body?: string): Promise<void> {
  const result = await downloadIfChanged(url, file, body === undefined ? KEEP : { ...KEEP, body });
  console.log(`  ${file}: ${result}`);
}

async function readJson<T>(file: string): Promise<T> {
  return JSON.parse(await readFile(file, 'utf8')) as T;
}
