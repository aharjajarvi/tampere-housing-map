/** What a freshly imported engine is asked before it is used, in Docker or in the package. */
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { defaultView, studyArea } from '../../src/config';
import type { StopWalks } from '../../src/coverage/walks';
import type { LonLat } from '../../src/geo';
import { oneToMany, vehicleModes } from '../../src/routing/oneToMany';
import { MotisWalkProvider } from '../../src/routing/MotisWalkProvider';
import { createRoutingProvider } from '../../src/routing/create';
import type { ScoreCell } from '../../src/score/types';
import type { NearbyWalks } from '../../src/score/walks';
import { finnishDate, finnishTimeToInstant, nextWeekday } from '../../src/time';
import type { TransitMeta } from '../../src/transit/types';
import { readColumns } from '../csv';
import { landCoverFile, readScoreSources } from '../score';
import { findNature, servicesByType } from '../score/convert';
import { sourceFiles } from '../services';
import { sportFiles } from '../sports';
import { buildNearbyWalks } from './nearby';
import { buildNearbyRides } from './rides';
import { inputs } from './state';
import { buildStopWalks } from './walks';

/** Where the app looks for the walks, among the processed files. */
export const walksFile = 'transit/walks.json';
/** The same for walks from homes to what is near them. */
export const nearbyWalksFile = 'score/walks.json';
const scoreCellsFile = 'data/processed/score/cells.json';
/** Another one makes files from earlier versions old. */
const NEARBY_FORMAT = 'walks, bike and car';
/** The engine loads its data in a few seconds; a slow disk gets much longer. */
const START_TIMEOUT_MS = 180_000;
/** Fewer stops within an hour of the centre on a weekday morning mean that a timetable is missing. */
const MIN_STOPS = 500;

export async function waitForEngine(baseUrl: string): Promise<void> {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/api/v1/health`);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`The engine did not answer at ${baseUrl}`);
}

/** The import does not fail when a timetable has nothing to offer. */
export async function checkTimetable(baseUrl: string): Promise<void> {
  const meta = JSON.parse(
    await readFile('data/processed/transit/meta.json', 'utf8'),
  ) as TransitMeta;
  const date = nextWeekday({ min: meta.validFrom, max: meta.validTo }, finnishDate());
  const stops = await createRoutingProvider(baseUrl).reachableStops({
    origin: defaultView.center,
    time: finnishTimeToInstant(date, '08:00'),
    maxMinutes: 60,
  });
  console.log(`${stops.length} stops are within an hour of the centre on ${date} at 08:00`);
  if (stops.length < MIN_STOPS) throw new Error('Too few stops: the import looks incomplete.');
}

export async function findWalks(baseUrl: string): Promise<StopWalks> {
  console.log('Working out walks from every stop');
  const stops = [
    ...(await readStops(inputs.nysse)),
    ...(await readStops(inputs.rail)).filter(isInStudyArea),
  ];
  const walks = await buildStopWalks(new MotisWalkProvider({ baseUrl }), stops);
  console.log(
    `  found walks from ${Object.keys(walks.stops).length} stops to ${walks.cells.length} hexagons`,
  );
  return walks;
}

/** Ways on foot, by bike and by car from every residential hexagon to services and nature. */
export async function findNearbyWalks(baseUrl: string): Promise<NearbyWalks> {
  console.log('Working out ways from homes to services and nature: takes about half an hour');
  const madeFrom = await nearbyVersion();
  const cells = JSON.parse(await readFile(scoreCellsFile, 'utf8')) as ScoreCell[];
  const { services, raster } = await readScoreSources();
  const targets = { nature: findNature(raster), services: servicesByType(services) };
  const walks = await buildNearbyWalks(new MotisWalkProvider({ baseUrl }), cells, targets);
  console.log(`  found walks from ${cells.length} hexagons`);
  const rides = await buildNearbyRides(
    ({ vehicle, ...query }) => oneToMany(baseUrl, { mode: vehicleModes[vehicle], ...query }),
    cells,
    targets,
  );
  console.log('  found ways by bike and car');
  return { madeFrom, ...walks, rides };
}

/** Whether `npm run data` has built and kept what those walks are worked out from. */
export function hasNearbySources(): boolean {
  return [scoreCellsFile, landCoverFile, ...sourceFiles, ...sportFiles()].every((file) =>
    existsSync(file),
  );
}

/** Whether the walks are missing, or older than the hexagons, services and nature they lead to. */
export async function areNearbyWalksOld(): Promise<boolean> {
  try {
    const text = await readFile(`data/processed/${nearbyWalksFile}`, 'utf8');
    return (JSON.parse(text) as NearbyWalks).madeFrom !== (await nearbyVersion());
  } catch {
    return true;
  }
}

/** The land cover is not read: a change in it shows in the hexagons. */
async function nearbyVersion(): Promise<string> {
  const hash = createHash('sha256').update(NEARBY_FORMAT);
  for (const file of [scoreCellsFile, ...sourceFiles, ...sportFiles()])
    hash.update(await readFile(file));
  return hash.digest('hex');
}

async function readStops(feedFile: string): Promise<LonLat[]> {
  const file = unzipSync(await readFile(feedFile), { filter: ({ name }) => name === 'stops.txt' });
  const bytes = file['stops.txt'];
  if (!bytes) throw new Error(`${feedFile} has no stops.txt`);
  const rows = readColumns(new TextDecoder().decode(bytes), ['stop_lon', 'stop_lat']);
  return Array.from(rows, ([lon, lat]): LonLat => [Number(lon), Number(lat)]);
}

function isInStudyArea([lon, lat]: LonLat): boolean {
  const [west, south, east, north] = studyArea.bounds;
  return lon >= west && lon <= east && lat >= south && lat <= north;
}
