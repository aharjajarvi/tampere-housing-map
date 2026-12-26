import { readFile } from 'node:fs/promises';
import { attributions, services, studyArea } from '../../src/config';
import { areaAt } from '../../src/prices/lookup';
import type { PostalAreaCollection } from '../../src/prices/types';
import type { Dataset } from '../dataset';
import { downloadIfChanged, readDownloadMeta } from '../download';
import { writeProcessed } from '../output';
import { readTiff } from '../tiff';
import { buildScoreCells } from './convert';
import { buildGreenShares } from './greenShare';
import { parseShops, shopQuery } from './shops';

const rawFile = 'data/raw/corine_2024.tif';
const shopsFile = 'data/raw/osm_shops.json';
const shopsUrl = `${services.overpassUrl}?${new URLSearchParams({ data: shopQuery })}`;
const WGS84 = 'http://www.opengis.net/def/crs/EPSG/0/4326';
const [west, south, east, north] = studyArea.bounds;

const query = new URLSearchParams([
  ['service', 'WCS'],
  ['version', '2.0.1'],
  ['request', 'GetCoverage'],
  ['coverageId', 'inspire_lc__LC.LandCoverRaster.2024'],
  ['format', 'image/tiff'],
  ['subsettingCrs', WGS84],
  ['outputCrs', WGS84],
  ['subset', `Long(${west},${east})`],
  ['subset', `Lat(${south},${north})`],
]);
const url = `${services.sykeLandCoverWcsUrl}?${query}`;

/** Uses the postal areas that the `prices` dataset builds, so it runs after it. */
export const score: Dataset = {
  id: 'score',
  async fetch() {
    // 60 MB, and one edition does not change.
    const result = await downloadIfChanged(url, rawFile, { keepForDays: 365 });
    console.log(`  ${rawFile}: ${result}`);
    // A free community service, and shops change slowly.
    const shops = await downloadIfChanged(shopsUrl, shopsFile, { keepForDays: 30 });
    console.log(`  ${shopsFile}: ${shops}`);
  },
  async build() {
    const areas = JSON.parse(
      await readFile('data/processed/prices/postal-areas.geojson', 'utf8'),
    ) as PostalAreaCollection;
    const shops = parseShops(JSON.parse(await readFile(shopsFile, 'utf8')));
    const raster = readTiff(await readFile(rawFile));
    const cells = buildScoreCells(raster, areas, shops);
    if (cells.length === 0) throw new Error('No residential hexagons found');
    await writeProcessed('score/cells.json', cells);
    console.log(`  built ${cells.length} residential hexagons, ${shops.length} grocery shops`);
    const shares = buildGreenShares(raster, (position) => areaAt(areas, position) !== null);
    await writeProcessed('green/shares.json', shares);
    console.log(`  built the green share of ${Object.keys(shares).length} hexagons`);
    const { fetchedAt } = await readDownloadMeta(rawFile);
    return {
      files: ['score/cells.json', 'green/shares.json'],
      sourceUrl: url,
      fetchedAt,
      attribution: `${attributions.corineHomes} | ${attributions.openStreetMapShops}`,
    };
  },
};
