import { existsSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

/** Saved next to each download as `<file>.meta.json`. */
export interface DownloadMeta {
  readonly url: string;
  /** The JSON body, for downloads that are POST requests. */
  readonly body?: string;
  readonly fetchedAt: string;
  readonly etag: string | null;
  readonly lastModified: string | null;
}

/**
 * Downloads `url` to `file` unless the server says the copy we have is current.
 * An interrupted download never replaces an existing file. For servers that cannot
 * say whether a file changed, `keepForDays` reuses a recent copy without asking.
 * With `body`, sends it as JSON in a POST request; a different body downloads anew.
 */
export async function downloadIfChanged(
  url: string,
  file: string,
  { keepForDays = 0, body }: { keepForDays?: number; body?: string } = {},
): Promise<'downloaded' | 'unchanged'> {
  const previous = await readMeta(file, url, body);
  const ageMs = previous ? Date.now() - Date.parse(previous.fetchedAt) : Infinity;
  if (ageMs < keepForDays * 24 * 60 * 60 * 1000) return 'unchanged';

  // Overpass turns away clients without a name of their own.
  const headers = new Headers({ 'User-Agent': 'map-data-pipeline/1.0' });
  if (previous?.etag) headers.set('If-None-Match', previous.etag);
  if (previous?.lastModified) headers.set('If-Modified-Since', previous.lastModified);

  if (body !== undefined) headers.set('Content-Type', 'application/json');

  const response = await fetch(
    url,
    body === undefined ? { headers } : { method: 'POST', headers, body },
  );
  if (previous && response.status === 304) return 'unchanged';
  if (response.status !== 200) throw new Error(`${url} returned ${response.status}`);

  await mkdir(dirname(file), { recursive: true });
  const partial = `${file}.part`;
  await writeFile(partial, new Uint8Array(await response.arrayBuffer()));
  await rename(partial, file);
  const meta: DownloadMeta = {
    url,
    ...(body === undefined ? {} : { body }),
    fetchedAt: new Date().toISOString(),
    etag: response.headers.get('etag'),
    lastModified: response.headers.get('last-modified'),
  };
  await writeFile(`${file}.meta.json`, `${JSON.stringify(meta, null, 2)}\n`);
  return 'downloaded';
}

export async function readDownloadMeta(file: string): Promise<DownloadMeta> {
  return JSON.parse(await readFile(`${file}.meta.json`, 'utf8')) as DownloadMeta;
}

/** Null when there is no usable earlier download of this request. */
async function readMeta(
  file: string,
  url: string,
  body: string | undefined,
): Promise<DownloadMeta | null> {
  if (!existsSync(file) || !existsSync(`${file}.meta.json`)) return null;
  const meta = await readDownloadMeta(file);
  return meta.url === url && meta.body === body ? meta : null;
}
