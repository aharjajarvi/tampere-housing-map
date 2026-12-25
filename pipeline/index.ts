/**
 * Data pipeline entry point (`npm run data`). Each dataset lives in its own
 * module; see spec section 6.5.
 */
import type { Dataset, ManifestEntry } from './dataset';
import { green } from './green';
import { writeProcessed } from './output';
import { prices } from './prices';
import { rail } from './rail';
import { score } from './score';
import { transit } from './transit';

const datasets: readonly Dataset[] = [transit, rail, green, prices, score];
const manifest: Record<string, ManifestEntry> = {};

for (const dataset of datasets) {
  console.log(`${dataset.id}: fetch`);
  await dataset.fetch();
  console.log(`${dataset.id}: build`);
  manifest[dataset.id] = await dataset.build();
}
await writeProcessed('manifest.json', manifest);
