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
import { collectServices } from '../services/convert';
import { readSources } from '../services';

const rawFile = 'data/raw/corine_2024.tif';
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

/**
 * Uses the postal areas that the `prices` dataset builds, and what `services` downloads, so it
 * runs after them.
 */
export const score: Dataset = {
  id: 'score',
  async fetch() {
    // 60 MB, and one edition does not change.
    const result = await downloadIfChanged(url, rawFile, { keepForDays: 365 });
    console.log(`  ${rawFile}: ${result}`);
  },
  async build() {
    const areas = JSON.parse(
      await readFile('data/processed/prices/postal-areas.geojson', 'utf8'),
    ) as PostalAreaCollection;
    const near = collectServices(
      await readSources(),
      (position) => areaAt(areas, position)?.municipality ?? null,
    );
    const raster = readTiff(await readFile(rawFile));
    const cells = buildScoreCells(raster, areas, near);
    if (cells.length === 0) throw new Error('No residential hexagons found');
    await writeProcessed('score/cells.json', cells);
    console.log(`  built ${cells.length} residential hexagons`);
    const shares = buildGreenShares(raster, (position) => areaAt(areas, position) !== null);
    await writeProcessed('green/shares.json', shares);
    console.log(`  built the green share of ${Object.keys(shares).length} hexagons`);
    const { fetchedAt } = await readDownloadMeta(rawFile);
    return {
      files: ['score/cells.json', 'green/shares.json'],
      sourceUrl: url,
      fetchedAt,
      attribution: `${attributions.corineHomes} | ${attributions.tampereServices} | ${attributions.openStreetMapServices}`,
    };
  },
};
