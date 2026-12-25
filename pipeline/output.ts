import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Writes a JSON file under data/processed/. */
export async function writeProcessed(path: string, content: unknown): Promise<void> {
  const file = join('data/processed', path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(content)}\n`);
}
