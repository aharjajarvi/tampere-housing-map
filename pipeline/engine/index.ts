/**
 * Renews the data of one's own routing engine (`npm run engine`): downloads newer timetables,
 * imports them when anything changed, and works out walks between stops and hexagons. With
 * `--force` it imports in any case. See spec section 6.8.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { defaultView, services, studyArea } from '../../src/config';
import type { LonLat } from '../../src/geo';
import { MotisWalkProvider } from '../../src/routing/MotisWalkProvider';
import { createRoutingProvider } from '../../src/routing/create';
import { finnishDate, finnishTimeToInstant, nextWeekday } from '../../src/time';
import type { TransitMeta } from '../../src/transit/types';
import { readColumns } from '../csv';
import { writeProcessed } from '../output';
import { rail } from '../rail';
import { buildDatasets, fetchDatasets } from '../run';
import { transit } from '../transit';
import { changedInputs, inputs, readImported, readInputs, streetMap, writeImported } from './state';
import { buildStopWalks } from './walks';

const walksFile = 'transit/walks.json';
const { ownEngineUrl } = services;
/** The engine loads its data in a few seconds; a slow disk gets much longer. */
const START_TIMEOUT_MS = 180_000;
/** Fewer stops within an hour of the centre on a weekday morning mean that a timetable is missing. */
const MIN_STOPS = 500;

async function main(): Promise<void> {
  if (!existsSync(streetMap))
    throw new Error(`${streetMap} is missing. README.md tells where to download it.`);

  await fetchDatasets([transit, rail]);
  const now = await readInputs();
  const changed = changedInputs(now, await readImported());
  const isForced = process.argv.includes('--force');
  if (changed.length === 0 && !isForced) {
    console.log('The engine has the newest data.');
    // A stopped engine is started, and nothing happens to a running one.
    await compose('up', '-d');
    await waitForEngine();
    if (!existsSync(`data/processed/${walksFile}`)) await writeWalks();
    return;
  }
  console.log(`To import: ${isForced ? 'everything' : changed.join(', ')}`);

  // What the map offers must match what the engine knows.
  await buildDatasets([transit, rail]);
  // The import writes over the files that a running engine reads from.
  await compose('stop', 'motis');
  await compose('run', '--rm', 'import');
  await compose('up', '-d', '--force-recreate');
  await waitForEngine();
  await checkTimetable();
  await writeWalks();
  // Last, so that a run that failed half-way is done again.
  await writeImported(now);
  console.log('The engine has the newest data. Reload the page to use it.');
}

function compose(...command: string[]): Promise<void> {
  const parameters = ['compose', '-f', inputs.compose, ...command];
  console.log(`docker ${parameters.join(' ')}`);
  return new Promise((resolve, reject) => {
    const child = spawn('docker', parameters, { stdio: ['ignore', 'inherit', 'inherit'] });
    child.on('error', (cause) =>
      reject(new Error('Docker could not be run. Is it installed?', { cause })),
    );
    child.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`docker compose ${command[0]} failed (${code})`)),
    );
  });
}

async function waitForEngine(): Promise<void> {
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${ownEngineUrl}/api/v1/health`);
      if (response.ok) return;
    } catch {
      // Not listening yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`The engine did not answer at ${ownEngineUrl}`);
}

/** The import does not fail when a timetable has nothing to offer. */
async function checkTimetable(): Promise<void> {
  const meta = JSON.parse(
    await readFile('data/processed/transit/meta.json', 'utf8'),
  ) as TransitMeta;
  const date = nextWeekday({ min: meta.validFrom, max: meta.validTo }, finnishDate());
  const stops = await createRoutingProvider(ownEngineUrl).reachableStops({
    origin: defaultView.center,
    time: finnishTimeToInstant(date, '08:00'),
    maxMinutes: 60,
  });
  console.log(`${stops.length} stops are within an hour of the centre on ${date} at 08:00`);
  if (stops.length < MIN_STOPS) throw new Error('Too few stops: the import looks incomplete.');
}

async function writeWalks(): Promise<void> {
  console.log('Working out walks from every stop');
  const stops = [
    ...(await readStops(inputs.nysse)),
    ...(await readStops(inputs.rail)).filter(isInStudyArea),
  ];
  const walks = await buildStopWalks(new MotisWalkProvider({ baseUrl: ownEngineUrl }), stops);
  await writeProcessed(walksFile, walks);
  console.log(
    `  built walks from ${Object.keys(walks.stops).length} stops to ${walks.cells.length} hexagons`,
  );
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

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  console.error('The engine is not up to date. Run "npm run engine" again when this is fixed.');
  process.exitCode = 1;
}
