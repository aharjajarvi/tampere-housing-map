import { readFile } from 'node:fs/promises';
import type { Dataset, ManifestEntry } from './dataset';
import { writeProcessed } from './output';

/** Builds datasets from what has been downloaded, and records them beside the others. */
export async function buildDatasets(datasets: readonly Dataset[]): Promise<void> {
  const manifest = await readManifest();
  for (const dataset of datasets) {
    console.log(`${dataset.id}: build`);
    manifest[dataset.id] = await dataset.build();
  }
  await writeProcessed('manifest.json', manifest);
}

export async function fetchDatasets(datasets: readonly Dataset[]): Promise<void> {
  for (const dataset of datasets) {
    console.log(`${dataset.id}: fetch`);
    await dataset.fetch();
  }
}

async function readManifest(): Promise<Record<string, ManifestEntry>> {
  try {
    const text = await readFile('data/processed/manifest.json', 'utf8');
    return JSON.parse(text) as Record<string, ManifestEntry>;
  } catch {
    return {};
  }
}
