/**
 * Renews the data of one's own routing engine (`npm run engine`): downloads newer timetables,
 * imports them when anything changed, and works out walks from stops and from homes. With
 * `--force` it imports in any case. See spec section 6.8.
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { services } from '../../src/config';
import { writeProcessed } from '../output';
import { rail } from '../rail';
import { buildDatasets, fetchDatasets } from '../run';
import { transit } from '../transit';
import {
  areNearbyWalksOld,
  checkTimetable,
  findNearbyWalks,
  findWalks,
  hasNearbySources,
  nearbyWalksFile,
  waitForEngine,
  walksFile,
} from './ready';
import { changedInputs, inputs, readImported, readInputs, streetMap, writeImported } from './state';

const { ownEngineUrl } = services;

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
    await waitForEngine(ownEngineUrl);
    if (!existsSync(`data/processed/${walksFile}`))
      await writeProcessed(walksFile, await findWalks(ownEngineUrl));
    if (await areNearbyWalksOld()) await renewNearbyWalks();
    return;
  }
  console.log(`To import: ${isForced ? 'everything' : changed.join(', ')}`);

  // What the map offers must match what the engine knows.
  await buildDatasets([transit, rail]);
  // The import writes over the files that a running engine reads from.
  await compose('stop', 'motis');
  await compose('run', '--rm', 'import');
  await compose('up', '-d', '--force-recreate');
  await waitForEngine(ownEngineUrl);
  await checkTimetable(ownEngineUrl);
  await writeProcessed(walksFile, await findWalks(ownEngineUrl));
  // The streets may have changed.
  await renewNearbyWalks();
  // Last, so that a run that failed half-way is done again.
  await writeImported(now);
  console.log('The engine has the newest data. Reload the page to use it.');
}

async function renewNearbyWalks(): Promise<void> {
  if (hasNearbySources())
    await writeProcessed(nearbyWalksFile, await findNearbyWalks(ownEngineUrl));
  else
    console.log(
      'Walks to services and nature stay estimates. Run "npm run data", then "npm run engine" again.',
    );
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

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  console.error('The engine is not up to date. Run "npm run engine" again when this is fixed.');
  process.exitCode = 1;
}
