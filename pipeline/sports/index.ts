import { existsSync, readFileSync } from 'node:fs';
import { attributions, services as endpoints, studyArea } from '../../src/config';
import { sportTypes } from '../../src/sports/types';
import type { Dataset } from '../dataset';
import { downloadIfChanged, readDownloadMeta } from '../download';
import { writeProcessed } from '../output';
import { buildSports, readSports, typeByCode, type LipasPage, type Sport } from './convert';

/**
 * Municipalities around the study area: the nearest beach can be on their side. Codes from
 * Statistics Finland's classification of 2026.
 */
const NEIGHBOURS = {
  Akaa: '020',
  Hattula: '082',
  Hämeenlinna: '109',
  Ikaalinen: '143',
  Juupajoki: '177',
  Jämsä: '182',
  'Mänttä-Vilppula': '508',
  Padasjoki: '576',
  Pälkäne: '635',
  Ruovesi: '702',
  Sastamala: '790',
  Urjala: '887',
} as const;

const municipalities = studyArea.municipalities.map(({ code }) => code);
/** The most that Lipas gives at a time. */
const PAGE_SIZE = 100;
const KEEP_FOR_DAYS = 30;

const pageUrl = (page: number) =>
  `${endpoints.lipasUrl}/sports-sites?${new URLSearchParams({
    'type-codes': Object.keys(typeByCode).join(),
    // Without zeros in front.
    'city-codes': [...municipalities, ...Object.values(NEIGHBOURS)].map(Number).join(),
    'page-size': String(PAGE_SIZE),
    page: String(page),
  })}`;
const pageFile = (page: number) => `data/raw/lipas_sports_${page}.json`;

const readPage = (page: number) => JSON.parse(readFileSync(pageFile(page), 'utf8')) as LipasPage;

/** The downloaded pages; the first one also when it is missing. */
export function sportFiles(): string[] {
  if (!existsSync(pageFile(1))) return [pageFile(1)];
  const count = readPage(1).pagination['total-pages'];
  return Array.from({ length: count }, (_, index) => pageFile(index + 1));
}

/** What has been downloaded, also for the score. */
export function readSportSources(): Sport[] {
  return readSports(sportFiles().map((_, index) => readPage(index + 1)));
}

/** Sports facilities from Lipas, the national register. */
export const sports: Dataset = {
  id: 'sports',
  async fetch() {
    // Pages of different days might not fit together, so all are as new as the first.
    const first = await downloadIfChanged(pageUrl(1), pageFile(1), { keepForDays: KEEP_FOR_DAYS });
    const files = sportFiles();
    for (let page = 2; page <= files.length; page++)
      await downloadIfChanged(pageUrl(page), pageFile(page), {
        keepForDays: first === 'downloaded' ? 0 : Infinity,
      });
    console.log(`  ${files.length} pages from Lipas: ${first}`);
  },
  async build() {
    const places = buildSports(readSportSources(), new Set(municipalities));
    const counts = sportTypes.map((type) => {
      const count = places.features.filter(({ properties }) => properties.type === type).length;
      if (count === 0) throw new Error(`No places of type "${type}" found`);
      return `${count} ${type}`;
    });
    await writeProcessed('sports/places.geojson', places);
    console.log(`  built places: ${counts.join(', ')}`);
    const { fetchedAt } = await readDownloadMeta(pageFile(1));
    return {
      files: ['sports/places.geojson'],
      sourceUrl: pageUrl(1),
      fetchedAt,
      attribution: attributions.lipas,
    };
  },
};
