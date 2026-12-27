import { readFile } from 'node:fs/promises';
import { attributions, services as endpoints } from '../../src/config';
import { areaAt } from '../../src/prices/lookup';
import type { PostalAreaCollection } from '../../src/prices/types';
import { serviceTypes } from '../../src/services/types';
import type { Dataset } from '../dataset';
import { downloadIfChanged, readDownloadMeta } from '../download';
import { overpassQuery, parseOverpass } from '../osm';
import { writeProcessed } from '../output';
import { parseGroceries, shopsFile, shopsUrl } from './shops';
import { buildServices, type CityLayer, type ServiceSources } from './convert';

const WORKSPACE = 'yleishyodylliset_ja_muut_julkiset_palvelut';
const query = overpassQuery('amenity', [
  'kindergarten',
  'school',
  'clinic',
  'doctors',
  'hospital',
  'pharmacy',
]);

const cityLayer = (layer: string) =>
  `${endpoints.tampereGeoserverUrl}/${WORKSPACE}/ows?${new URLSearchParams({
    service: 'WFS',
    version: '2.0.0',
    request: 'GetFeature',
    typeNames: `${WORKSPACE}:${layer}`,
    outputFormat: 'application/json',
    srsName: 'EPSG:4326',
  })}`;

const amenities = {
  url: `${endpoints.overpassUrl}?${new URLSearchParams({ data: query })}`,
  file: 'data/raw/osm_services.json',
};
const schools = { url: cityLayer('KOULUT_GSVIEW'), file: 'data/raw/tampere_schools.json' };
const daycares = { url: cityLayer('PAIVAKODIT_GSVIEW'), file: 'data/raw/tampere_daycares.json' };

/** Every file that `readSources` reads. */
export const sourceFiles = [shopsFile, amenities.file, schools.file, daycares.file];

const readJson = async (file: string) => JSON.parse(await readFile(file, 'utf8')) as unknown;

/** What has been downloaded, also for the score. */
export async function readSources(): Promise<ServiceSources> {
  return {
    groceries: parseGroceries(await readJson(shopsFile)),
    amenities: parseOverpass(await readJson(amenities.file)),
    citySchools: (await readJson(schools.file)) as CityLayer,
    cityDaycares: (await readJson(daycares.file)) as CityLayer,
  };
}

/** Uses the postal areas that the `prices` dataset builds, so it runs after it. */
export const services: Dataset = {
  id: 'services',
  async fetch() {
    // All of these change slowly, and none can say whether it has.
    const downloads = [{ url: shopsUrl, file: shopsFile }, amenities, schools, daycares];
    for (const { url, file } of downloads) {
      const result = await downloadIfChanged(url, file, { keepForDays: 30 });
      console.log(`  ${file}: ${result}`);
    }
  },
  async build() {
    const areas = (await readJson(
      'data/processed/prices/postal-areas.geojson',
    )) as PostalAreaCollection;
    const places = buildServices(
      await readSources(),
      (position) => areaAt(areas, position)?.municipality ?? null,
    );
    const counts = serviceTypes.map((type) => {
      const count = places.features.filter(({ properties }) => properties.type === type).length;
      if (count === 0) throw new Error(`No places of type "${type}" found`);
      return `${count} ${type}`;
    });
    await writeProcessed('services/places.geojson', places);
    console.log(`  built places: ${counts.join(', ')}`);
    const { fetchedAt } = await readDownloadMeta(amenities.file);
    return {
      files: ['services/places.geojson'],
      sourceUrl: amenities.url,
      fetchedAt,
      attribution: `${attributions.tampereServices} | ${attributions.openStreetMapServices}`,
    };
  },
};
