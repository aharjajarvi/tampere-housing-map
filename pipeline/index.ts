/**
 * Data pipeline entry point (`npm run data`). Each dataset lives in its own
 * module; see spec section 6.5.
 */
import type { Dataset } from './dataset';
import { areNearbyWalksOld } from './engine/ready';
import { changedInputs, readImported, readInputs } from './engine/state';
import { green } from './green';
import { prices } from './prices';
import { rail } from './rail';
import { buildDatasets, fetchDatasets } from './run';
import { score } from './score';
import { services } from './services';
import { sports } from './sports';
import { transit } from './transit';

const datasets: readonly Dataset[] = [transit, rail, green, prices, services, sports, score];

for (const dataset of datasets) {
  await fetchDatasets([dataset]);
  await buildDatasets([dataset]);
}

const imported = await readImported();
if (imported && changedInputs(await readInputs(), imported).length > 0)
  console.log('Your routing engine still has older data. Run "npm run engine" to renew it.');
else if (imported && (await areNearbyWalksOld()))
  console.log('Walks to services and nature are out of date. Run "npm run engine" to renew them.');
