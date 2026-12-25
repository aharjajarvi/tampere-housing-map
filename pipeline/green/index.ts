import { readFile } from 'node:fs/promises';
import { attributions, services } from '../../src/config';
import type { Dataset } from '../dataset';
import { downloadIfChanged, readDownloadMeta } from '../download';
import { writeProcessed } from '../output';
import { buildParks, type ParkPartCollection } from './convert';

const LAYER = 'locus:Asemakaavoitettu_vihera_RpaParkPart_Polygon_gsview';
const rawFile = 'data/raw/tampere_parks.json';

const query = new URLSearchParams({
  service: 'WFS',
  version: '2.0.0',
  request: 'GetFeature',
  typeNames: LAYER,
  outputFormat: 'application/json',
  srsName: 'EPSG:4326',
});
const url = `${services.tampereGeoserverUrl}/locus/ows?${query}`;

export const green: Dataset = {
  id: 'green',
  async fetch() {
    // The server cannot say whether the data changed, and it is 20 MB.
    const result = await downloadIfChanged(url, rawFile, { keepForDays: 7 });
    console.log(`  ${rawFile}: ${result}`);
  },
  async build() {
    const parts = JSON.parse(await readFile(rawFile, 'utf8')) as ParkPartCollection;
    const parks = buildParks(parts);
    await writeProcessed('green/parks.geojson', parks);
    console.log(`  built ${parks.features.length} parks from ${parts.features.length} parts`);
    const { fetchedAt } = await readDownloadMeta(rawFile);
    return {
      files: ['green/parks.geojson'],
      sourceUrl: url,
      fetchedAt,
      attribution: attributions.tampereParks,
    };
  },
};
