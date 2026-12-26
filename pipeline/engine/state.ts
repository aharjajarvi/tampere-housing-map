import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';

/** What the engine imports. The compose file names the engine's version. */
export const inputs = {
  nysse: 'data/raw/gtfs_tampere.zip',
  rail: 'data/raw/gtfs_rail.zip',
  config: 'routing-engine/config.yml',
  compose: 'routing-engine/compose.yaml',
} as const;
export const streetMap = 'motis-data/input/finland.osm.pbf';
const recordFile = 'motis-data/imported.json';

/** Tells versions of the inputs apart, by name. */
export type Inputs = Readonly<Record<string, string>>;

export async function readInputs(): Promise<Inputs> {
  const found: Record<string, string> = {};
  for (const [name, file] of Object.entries(inputs)) {
    if (!existsSync(file)) continue;
    found[name] = createHash('sha256')
      .update(await readFile(file))
      .digest('hex');
  }
  if (existsSync(streetMap)) {
    // Too large to read every time.
    const { size, mtimeMs } = await stat(streetMap);
    found.streets = `${size} ${Math.round(mtimeMs)}`;
  }
  return found;
}

/** What the last import read; null when it was not run by the script. */
export async function readImported(): Promise<Inputs | null> {
  try {
    return JSON.parse(await readFile(recordFile, 'utf8')) as Inputs;
  } catch {
    return null;
  }
}

export async function writeImported(used: Inputs): Promise<void> {
  await writeFile(recordFile, `${JSON.stringify(used, null, 2)}\n`);
}

/** Names of the inputs that differ from those of the last import. */
export function changedInputs(now: Inputs, imported: Inputs | null): string[] {
  const names = new Set([...Object.keys(now), ...Object.keys(imported ?? {})]);
  return [...names].filter((name) => now[name] !== imported?.[name]);
}
